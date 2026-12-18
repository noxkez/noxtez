import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { init } from "@embedpdf/pdfium";
import { PDFDict, PDFDocument, PDFName, PDFString } from "pdf-lib";
import { processPage } from "../src/components/studio/pdf-text";
import { repackPdf } from "../src/engine/pdf-compress";
import { invoiceField, invoiceLink, searchableFormPdf, selectableInvoiceText } from "./fixtures/pdf-compress";

test("lossless repack shrinks a searchable linked fillable PDF and preserves real behavior",async()=>{
  const original=await searchableFormPdf();
  const out=await repackPdf(original);
  assert.equal(out.status,"compressed");
  if(out.status!=="compressed")return;
  assert.ok(out.bytes.length<original.length);
  const doc=await PDFDocument.load(out.bytes);
  const annotation=doc.getPage(0).node.Annots()!.lookup(0,PDFDict);
  assert.equal(annotation.lookup(PDFName.of("Subtype"),PDFName).asString(),"/Link");
  const uri=annotation.lookup(PDFName.of("A"),PDFDict).lookup(PDFName.of("URI"),PDFString);
  assert.equal(uri.decodeText(),invoiceLink);
  assert.equal(doc.getForm().getTextField(invoiceField).getText(),"Approved by reviewer 1");
  doc.getForm().getTextField(invoiceField).setText("Edited after compression");
  const edited=await PDFDocument.load(await doc.save());
  assert.equal(edited.getForm().getTextField(invoiceField).getText(),"Edited after compression");
  const wasmBinary=await readFile("public/engines/pdfium.wasm");
  const lib=await init({wasmBinary} as Parameters<typeof init>[0]);
  lib.PDFiumExt_Init();
  assert.ok(processPage(lib,out.bytes,0).runs.some(run=>run.text===selectableInvoiceText));
});

test("does not replace an already packed source with an equal or larger copy",async()=>{
  const original=await searchableFormPdf({packed:true});
  const before=original.slice();
  assert.deepEqual(await repackPdf(original),{status:"not-smaller"});
  assert.deepEqual(original,before);
});

test("does not rewrite files marked as digitally signed or a malformed input",async()=>{
  const original=await searchableFormPdf({signed:true});
  assert.deepEqual(await repackPdf(original),{status:"unsupported"});
  const broken=new TextEncoder().encode("%PDF-1.7\nnot a document");
  assert.notEqual((await repackPdf(broken)).status,"compressed");
});
