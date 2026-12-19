import test from "node:test";
import assert from "node:assert/strict";
import {PDFDocument,PDFName,PDFHexString,PDFArray,StandardFonts} from "pdf-lib";
import {inspectMedia,runMedia} from "../src/engine/file-workbench-media";

async function fixture(){
  const doc=await PDFDocument.create();
  doc.setTitle("Private synthetic test title");
  doc.setAuthor("Private synthetic test author");
  const page=doc.addPage([600,300]);
  const font=await doc.embedFont(StandardFonts.Helvetica);
  page.drawText("Keep this page content", {x:30,y:35,font});
  doc.addPage([600,300]);
  const metadata=doc.context.stream("<xmp>private fixture XMP</xmp>",{Type:"Metadata",Subtype:"XML"});
  doc.catalog.set(PDFName.of("Metadata"),doc.context.register(metadata));
  return doc;
}
const asFile=async(doc:PDFDocument)=>new File([new Uint8Array(await doc.save({useObjectStreams:false}))],"sample.pdf",{type:"application/pdf"});

test("workbench PDF inspection uses content and reports page count without claiming scans in Node",async()=>{
  const pdf=await asFile(await fixture());
  const report=await inspectMedia(pdf);
  assert.equal(report.kind,"pdf");
  assert.ok(report.summary.includes("2 page(s)"));
  assert.equal(report.links?.[0].href,"/tools/pdf-ocr");
  assert.ok(!report.recommended.includes("pdf-remove-blank"));
});

test("PDF metadata chaining removes the Info dictionary and XMP bytes, preserves pages and original",async()=>{
  const file=await asFile(await fixture()), before=new Uint8Array(await file.arrayBuffer());
  const result=await runMedia(file,[{id:"pdf-compress"},{id:"pdf-strip-metadata"}]);
  const after=new Uint8Array(await result.blob.arrayBuffer());
  const parsed=await PDFDocument.load(after,{updateMetadata:false});
  assert.equal(result.name,"sample-noxtez.pdf");
  assert.equal(parsed.getPageCount(),2);
  assert.equal(parsed.context.trailerInfo.Info,undefined);
  assert.equal(parsed.catalog.has(PDFName.of("Metadata")),false);
  assert.equal(new TextDecoder().decode(after).includes("private fixture XMP"),false);
  assert.equal((await PDFDocument.load(before)).getTitle(),"Private synthetic test title");
  assert.ok(parsed.getPage(0).node.Contents());
});

test("PDF refuses to strip a shared XMP stream",async()=>{
  const doc=await fixture();
  doc.getPage(0).node.set(PDFName.of("Metadata"),doc.catalog.get(PDFName.of("Metadata"))!);
  await assert.rejects(runMedia(await asFile(doc),[{id:"pdf-strip-metadata"}]),/shares references/);
});

test("PDF refuses signature markers, and never deletes pages without explicit true",async()=>{
  const doc=await fixture();
  await assert.rejects(runMedia(await asFile(doc),[{id:"pdf-remove-blank",options:{confirmed:"true"}}]),/confirm/i);
  const sig=doc.context.obj({Type:"Sig",ByteRange:[0,0,0,0],Contents:PDFHexString.of("00")});
  doc.getPage(0).node.set(PDFName.of("SignatureFixture"),doc.context.register(sig));
  const signed=await asFile(doc);
  const report=await inspectMedia(signed);
  assert.deepEqual(report.recommended,[]);
  await assert.rejects(runMedia(signed,[{id:"pdf-strip-metadata"}]),/signed/i);
  await assert.rejects(runMedia(signed,[{id:"pdf-compress"}]),/signed/i);
});

test("document's synthetic empty array does not count as visual proof without a browser",async()=>{
  const doc=await fixture();
  doc.getPage(1).node.set(PDFName.of("Contents"),PDFArray.withContext(doc.context));
  const file=await asFile(doc);
  const result=await runMedia(file,[{id:"pdf-remove-blank",options:{confirmed:true}}]);
  assert.equal(result.blob,file);
  assert.equal(result.name,file.name);
});

test("image metadata inspection validates actual magic and dimensions, not MIME alone",async()=>{
  const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a47kAAAAASUVORK5CYII=","base64");
  const report=await inspectMedia(new File([new Uint8Array(png)],"mislabel.jpg",{type:"image/jpeg"}));
  assert.equal(report.kind,"image");
  assert.match(report.summary[0],/PNG · 1 × 1 px/);
  assert.ok(report.recommended.includes("image-webp"));
});

test("image pixel limits are enforced before browser decode",async()=>{
  const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a47kAAAAASUVORK5CYII=","base64");
  png.writeUInt32BE(25000,16);
  const file=new File([new Uint8Array(png)],"oversize.png",{type:"image/png"});
  await assert.rejects(runMedia(file,[{id:"image-resize"}]),/megapixels/);
});

test("animated PNG is reported but never flattened",async()=>{
  const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a47kAAAAASUVORK5CYII=","base64");
  // Valid acTL chunk structure with two frames. No canvas decode is needed
  // to refuse this animation (the remaining file is a still-image fixture).
  const animation=Buffer.from("000000086163544c0000000200000000f38d9370","hex");
  const file=new File([new Uint8Array(Buffer.concat([png.subarray(0,33),animation,png.subarray(33)]))],"motion.png",{type:"image/png"});
  const report=await inspectMedia(file);
  assert.deepEqual(report.recommended,[]);
  assert.match(report.warnings.join(" "),/animated/i);
  await assert.rejects(runMedia(file,[{id:"image-webp"}]),/animated/i);
});
