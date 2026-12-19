import {workflowTools} from "../src/lib/directory/workflows";
import {videoTools} from "../src/lib/directory/video";
import test from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { unzipSync } from "fflate";
import { tools,getTool,searchTools } from "../src/lib/catalog";
import { operations } from "../src/lib/operations";
import { daily,documents } from "../src/lib/directory/daily";
import { calculators } from "../src/lib/directory/calculators";
import { runTool } from "../src/engine/run";

const run=(id:string,values:Record<string,string>={},text=getTool(id)?.sample??"",files:File[]=[])=>runTool({id,text,files,values});
test("registry is searchable and all routes fit owner settings",()=>{
  assert.equal(tools.length,1008+workflowTools.length+videoTools.length);
  assert.equal(getTool("regional-voice"),undefined,"removed tool must not return to the registry");
  for (const id of ["csv-delimiters","csv-reshape","csv-reconciliation","csv-schema","csv-split","csv-append"]) assert.equal(getTool(id)?.category,"data",id);
  for(const tool of tools){
    assert.ok(tool.id.length<=48,tool.id);
    assert.equal(searchTools(tool.title,tools,1)[0]?.id,tool.id);
  }
});
test("expanded catalog executes all samples, validates barcode markup and round trips every unit",async()=>{
  for(const [id,op] of operations) {
    const result=await run(id);
    if(op.source==="barcode"){
      const svg=await result.files![0].blob.text();
      assert.match(svg,/<svg\b/,id);assert.match(svg,/<path\b/,id);assert.doesNotMatch(svg,/<script|<foreignObject/i);
    } else {
      assert.ok(result.text,id);
      assert.doesNotMatch(result.text,/^(?:undefined|NaN|null|Does not match|\{\}|\[\]|\(empty text\))$/,id);
      if(op.source==="unit"){
        const choices=getTool(id)!.fields![1].choices!;
        for(const to of choices.slice(1)){
          const converted=await run(id,{amount:"23",to});
          const back=await run(id,{amount:converted.text!.split(" ")[0],from:to,to:choices[0]});
          assert.ok(Math.abs(parseFloat(back.text!)-23)<1e-6,id+" "+to);
        }
      }
    }
  }
});
test("every daily calculator matches an expected numerical answer",async()=>{
  for(const item of calculators){
    const n=parseFloat((await run(item.id)).text!);
    assert.ok(Math.abs(n-item.expected)<1e-6,item.id+" got "+n);
    await assert.rejects(run(item.id,{a:""}));
  }
});
test("daily text tools handle representative inputs",async()=>{
  const expected:Record<string,string>={
    "replace-text":"Hello Noxtez, hello Noxtez!","compare-text":"+ Second draft","line-sort":"Item 2\nItem 9\nItem 11","word-frequency":"hello\t2","reverse-text":"🌍 olleH",
    "line-numbers":"2. Two","empty-lines":"Hello\nWorld","wrap-text":"\n","list-join":"Lime, Orange, Apple","email-extract":"team@example.org","url-extract":"https://example.org/docs",
    "html-escape":"&lt;p&gt;Salt &amp; pepper&lt;/p&gt;","yaml-json":'"active": true',"json-yaml":"title: Hello","json-keys":"/items/0/id = 12","json-sort":'  "a": {',
    "json-lines":'{"id":1}\n{"id":2}',"lines-json":'"id": 2',"url-parts":'"host": "example.org"',"query-string":"q=tea+%26+coffee&page=1","utf8-hex":"4e 6f 78 74 65 7a",
    "hex-utf8":"Noxtez","codepoints":"U+1F642","morse":"... --- ...","color-convert":"#4263eb","color-contrast":":1","color-gradient":"#2656ee","regex":"Order 456",
    "blake3":"6437b3ac38465133ffb63b75273a8db548c558465d79db03fd359c6cd5bd9d85"
  };
  for(const t of daily){
    const result=await run(t.id);
    if(t.id==="text-zip"){
      const content=unzipSync(new Uint8Array(await result.files![0].blob.arrayBuffer()));
      assert.equal(new TextDecoder().decode(content["document.txt"]),t.sample);
    }else assert.ok(result.text?.includes(expected[t.id]),t.id+" got "+result.text);
  }
});
test("PDF edits create readable results and preserve page order",async()=>{
  const doc=await PDFDocument.create();doc.addPage([100,200]);doc.addPage([300,400]);
  const file=new File([new Uint8Array(await doc.save())],"original.pdf",{type:"application/pdf"});
  for(const item of documents){
    const out=await run(item.id,{Title:"Edited"},"",[file]);
    const edited=await PDFDocument.load(await out.files![0].blob.arrayBuffer());
    if(item.id==="pdf-delete")assert.deepEqual(edited.getPages().map(p=>p.getWidth()),[300]);
    else if(item.id==="pdf-metadata")assert.equal(edited.getTitle(),"Edited");
    else for(const page of edited.getPages())assert.ok(page.node.Contents());
  }
  await assert.rejects(run("pdf-delete",{pages:"1-2"},"",[file]));
});
test("independent reference results and invalid cases",async()=>{
  for(const [id,value] of Object.entries({"sheet-dsum":"17","math-det":"11","date-getisoweek":"29","sheet-daverage":"8.5","math-fibonacci":"144","sheet-countif":"6","math-primefactors":"[2,2,2,3,3,5]"})){
    assert.equal((await run(id)).text?.replace(/\s/g,""),value,id);
  }
  assert.deepEqual(JSON.parse((await run("sheet-unique")).text!),[2,4,5,7,8,10,15]);
  assert.equal((await run("sheet-average",{p0:"10,20\n30"})).text,"20");
  assert.equal((await run("validate-isemail",{p0:"invalid"})).text,"Does not match the expected format");
  assert.equal((await run("morse",{a:"Decode"},"... --- ...")).text,"SOS");
  const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  assert.equal((await run("morse",{a:"Decode"},(await run("morse",{},alphabet)).text)).text,alphabet);
  await assert.rejects(run("stats-permutationsheap",{p0:"[1,2,3,4,5,6,7,8]"}));
  await assert.rejects(run("sheet-expand",{p1:"5000",p2:"1000"}));
  await assert.rejects(run("geo-squaregrid",{p1:"0.00001"}));
  await assert.rejects(run("date-adddays",{p0:"2026-02-31"}));
});
