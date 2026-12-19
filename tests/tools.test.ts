import {workflowTools} from "../src/lib/directory/workflows";
import {videoTools} from "../src/lib/directory/video";
import { studioTools } from "../src/lib/directory/studio";
import { daily,documents } from "../src/lib/directory/daily";
import { calculators } from "../src/lib/directory/calculators";
import { operations } from "../src/lib/operations";
import test from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { categories,tools } from "../src/lib/catalog";
import { detectFile,validateFiles } from "../src/lib/files";
import { runTool } from "../src/engine/run";
import { parseCsv,encodeCsv } from "../src/engine/csv";
import { pageIndices } from "../src/engine/pdf";
import { toolReply } from "../src/lib/tez-search";
import type { ToolOutput } from "../src/engine/types";

const pdf = async (count:number) => {
  const document = await PDFDocument.create();
  document.setTitle("Noxtez fixture");
  for (let index=0;index<count;index++) document.addPage([200+index,300]);
  return new File([new Uint8Array(await document.save())],"fixture.pdf",{ type:"application/pdf" });
};
const png = () => new File([Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jv9sAAAAASUVORK5CYII=","base64")],"tiny.png",{type:"image/png"});
const start = (id:string,text="",values:Record<string,string>={},files:File[]=[]) => runTool({ id,text,values,files });
const cases:Record<string,()=>Promise<ToolOutput>> = {
  "json-format":() => start("json-format",'{"a":9007199254740993,"nested":[{},2]}'),
  "json-minify":() => start("json-minify",'{ "a" : " x " }'),
  "csv-to-json":() => start("csv-to-json",'a,b\r\n"one,two","say ""hi"""'),
  "json-to-csv":() => start("json-to-csv",'[{"name":"Alice","value":"=1+1"},{"value":-50}]'),
  "csv-dedupe":() => start("csv-dedupe","a,b\n1,2\n1,2\n2,3"),
  "csv-summary":() => start("csv-summary","a,b\n1, \n,2"),
  "word-count":() => start("word-count","One two. Three!"),
  "text-case":() => start("text-case","Noxtez café!",{mode:"Lowercase"}),
  "text-lines":() => start("text-lines","A\r\nB\r\nA"),
  "slug":() => start("slug","Café + the Work"),
  "base64":() => start("base64","é 🚀"),
  "url-codec":() => start("url-codec","a & b"),
  "uuid":() => start("uuid","",{count:"4"}),
  "timestamp":() => start("timestamp","0"),
  "hash":() => start("hash","abc"),
  "checksum":() => start("checksum","",{},[new File(["abc"],"any.dat")]),
  "password":() => start("password","",{length:"32"}),
  "random-token":() => start("random-token","",{bytes:"16"}),
  "profit-margin":() => start("profit-margin"),
  "break-even":() => start("break-even","",{fixed:"0.2",price:"0.3",variable:"0.2"}),
  "discount":() => start("discount"),
  "loan-emi":() => start("loan-emi","",{principal:"1200",rate:"0",months:"12"}),
  "percentage":() => start("percentage"),
  "unit-convert":() => start("unit-convert","",{value:"1",from:"Miles",to:"Feet"}),
  "pdf-merge":async () => start("pdf-merge","",{},[await pdf(1),await pdf(2)]),
  "pdf-split":async () => start("pdf-split","",{pages:"2",mode:"Individual files"},[await pdf(2)]),
  "pdf-rotate":async () => start("pdf-rotate","",{pages:"2",angle:"90"},[await pdf(2)]),
  "pdf-reorder":async () => start("pdf-reorder","",{pages:"2,1"},[await pdf(2)]),
  "pdf-info":async () => start("pdf-info","",{},[await pdf(2)]),
  "image-to-pdf":async () => start("image-to-pdf","",{},[png()]),
};

test("live registry has valid routes, categories, metadata and exercised tool IDs",() => {
  const ids = tools.map(tool => tool.id);
  assert.equal(new Set(ids).size,ids.length);
  const browserCases = ["xlsx-to-csv","docx-text-extractor","image-compress","image-convert","image-resize","image-rotate","image-info","qr-code","csv-reconciliation","csv-reshape","csv-schema","csv-delimiters"];
  assert.deepEqual([...ids].sort(),[...Object.keys(cases),...browserCases,...workflowTools.map(t=>t.id),...videoTools.map(t=>t.id),...studioTools.map(t=>t.id),...operations.keys(),...[...daily,...documents,...calculators].map(t=>t.id)].sort());
  for (const tool of tools) {
    assert.match(tool.id,/^[a-z0-9-]+$/); assert.ok(categories.some(category => category.id===tool.category));
    assert.ok(tool.guide.length > 20 && tool.maxBytes > 0 && tool.seo.description);
    assert.ok(tool.related.every(id => ids.includes(id) && id!==tool.id));
  }
});
const sha = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
for (const [id,execute] of Object.entries(cases)) {
  test(id+" processes a representative input",async () => {
    const output = await execute();
    switch (id) {
      case "json-format": assert.equal(output.text?.includes("9007199254740993"),true); assert.equal(output.text?.includes('\n  "a"'),true); break;
      case "json-minify": assert.equal(output.text,'{"a":" x "}'); break;
      case "csv-to-json": assert.deepEqual(JSON.parse(output.text!),[{a:"one,two",b:'say "hi"'}]); break;
      case "json-to-csv": assert.equal(output.text,"name,value\r\nAlice,'=1+1\r\n,-50"); break;
      case "csv-dedupe": assert.equal(output.text,"a,b\r\n1,2\r\n2,3"); break;
      case "csv-summary": assert.deepEqual(output.rows?.[0],{Column:"a",Rows:2,Blank:1,Filled:1}); break;
      case "word-count": assert.deepEqual(output.rows?.slice(0,3).map(row => row.Value),[3,15,2]); break;
      case "text-case": assert.equal(output.text,"noxtez café!"); break;
      case "text-lines": assert.equal(output.text,"A\nB"); break;
      case "slug": assert.equal(output.text,"cafe-the-work"); break;
      case "base64": assert.equal((await start(id,output.text,{mode:"Decode"})).text,"é 🚀"); break;
      case "url-codec": assert.equal((await start(id,output.text,{mode:"Decode"})).text,"a & b"); break;
      case "uuid": assert.equal(new Set(output.text?.split("\n")).size,4); assert.match(output.text!,/-4[0-9a-f]{3}-[89ab]/); break;
      case "timestamp": assert.equal(output.text,"1970-01-01T00:00:00.000Z"); break;
      case "hash": case "checksum": assert.equal(output.text,sha); break;
      case "password": assert.equal(output.text?.length,32); break;
      case "random-token": assert.match(output.text!,/^[0-9a-f]{32}$/); break;
      case "profit-margin": assert.equal(output.rows?.[1].Value,"40.00%"); break;
      case "break-even": assert.equal(output.rows?.[0].Value,2); break;
      case "discount": assert.equal(output.rows?.[1].Value,"85.00"); break;
      case "loan-emi": assert.equal(output.rows?.[0].Value,"100.00"); break;
      case "percentage": assert.equal(output.text,"30.0000"); break;
      case "unit-convert": assert.equal(output.text,"5,280.00000000 feet"); break;
      case "pdf-info": assert.deepEqual(JSON.parse(output.text!).pages,2); break;
      default: {
        const result = await PDFDocument.load(await output.files![0].blob.arrayBuffer());
        if (id==="pdf-merge") assert.equal(result.getPageCount(),3);
        if (id==="pdf-split") { assert.equal(result.getPageCount(),1);assert.equal(result.getPage(0).getWidth(),201); }
        if (id==="pdf-rotate") assert.equal(result.getPage(1).getRotation().angle,90);
        if (id==="pdf-reorder") assert.equal(result.getPage(0).getWidth(),201);
        if (id==="image-to-pdf") assert.equal(result.getPageCount(),1);
      }
    }
  });
}

test("malformed and oversized files, malformed input, and invalid ranges fail safely",async () => {
  assert.equal(await detectFile(new File(["plain text"],"fake.png")),null);
  assert.equal(await detectFile(png()),"PNG");
  assert.equal(await detectFile(await pdf(1)),"PDF");
  assert.throws(() => parseCsv('name,id\n"a,2'),/unclosed/);
  assert.throws(() => parseCsv("a,b\n1"),/field count/);
  assert.equal(encodeCsv([["  =1+1","line\nbreak"]]),"'  =1+1,\"line\nbreak\"");
  assert.throws(() => pageIndices("1,1",5),/at most once/);
  assert.throws(() => pageIndices("2-9",5),/ascending ranges/);
  await assert.rejects(start("json-format","{broken"),SyntaxError);
  await assert.rejects(start("pdf-info","",{},[new File(["%PDF-foobar"],"bad.pdf")]),/valid PDF file/);
  await assert.rejects(start("pdf-merge","",{},[await pdf(1)]),/at least two/);
  await assert.rejects(validateFiles(tools.find(tool => tool.id==="checksum")!,[new File([new Uint8Array(25_000_001)],"large")]),/size limit/);
  await assert.rejects(start("base64","wyg=",{mode:"Decode"}),/valid standard Base64/);
  await assert.rejects(start("timestamp","2025-02-30T00:00:00Z",{mode:"ISO to seconds"}),/valid ISO datetime/);
  await assert.rejects(start("percentage","",{mode:"Part as percent",b:"0"}),/nonzero/);
});
test("CSV workflow chains both real tools",async () => {
  const result = await runTool({id:"csv-dedupe",workflow:"csv-cleanup",text:"a,b\n1,2\n1,2\n2,3",files:[],values:{}});
  assert.deepEqual(JSON.parse(result.text!),[{a:"1",b:"2"},{a:"2",b:"3"}]);
});
test("Tez understands natural language direction, follow-ups, workflows and availability",() => {
  assert.equal(toolReply("I want to merge four PDFs",tools)?.recommendations[0].id,"pdf-merge");
  assert.equal(toolReply("Which tool can calculate my business profit?",tools)?.recommendations[0].id,"profit-margin");
  assert.equal(toolReply("Can I convert JSON to CSV?",tools)?.recommendations[0].url,"/tools/json-to-csv");
  assert.equal(toolReply("Can I convert JSON to CSV?",tools.filter(tool => tool.id!=="json-to-csv"))?.source,"unavailable");
  assert.equal(toolReply("Can I compress a video?",tools)?.source,"unavailable");
  assert.equal(toolReply("What formats are supported?",tools,"Resize an image")?.recommendations[0].id,"image-resize");
  assert.deepEqual(toolReply("Remove duplicate CSV rows and then convert CSV to JSON",tools)?.recommendations.map(tool => tool.id),["csv-dedupe","csv-to-json"]);
  assert.equal(toolReply("What caused a lunar eclipse?",tools),null);
});

