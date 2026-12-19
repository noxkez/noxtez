import assert from "node:assert/strict";
import test from "node:test";
import {documentPreviewBytes,readDocumentSnippet} from "../src/components/document-file-preview";

test("document snippet reads only the bounded prefix and safely drops an incomplete UTF-8 sequence",async()=>{
  const prefix="x".repeat(documentPreviewBytes-1);
  const result=await readDocumentSnippet(new Blob([prefix+"é"+"PAST THE LIMIT"]));
  assert.equal(result.text,prefix);
  assert.equal(result.truncated,true);
});
test("complete previews retain source markup as text and reject invalid UTF-8",async()=>{
  const text='<!doctype html><script>window.synthetic=true</script>\tHello';
  assert.deepEqual(await readDocumentSnippet(new Blob([text])),{text,truncated:false});
  await assert.rejects(()=>readDocumentSnippet(new Blob([Uint8Array.of(0xff,0xfe,0xff)])));
});
