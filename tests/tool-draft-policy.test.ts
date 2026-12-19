import assert from "node:assert/strict";
import {test} from "node:test";
import {getTool} from "../src/lib/catalog";
import {allowsGenericDraft,allowsGenericDraftText,genericDraftOptions} from "../src/lib/tool-draft-policy";

test("generic recovery keeps only validated choices and allowlisted small tool options",()=>{
  const pdf=getTool("pdf-split")!;
  assert.deepEqual(genericDraftOptions(pdf,{pages:"1, 3-5",mode:"Combined PDF",password:"secret"}),{pages:"1, 3-5",mode:"Combined PDF"});
  assert.deepEqual(genericDraftOptions(pdf,{pages:"__secrets__",mode:"invented",extra:"x"}),{});
  assert.deepEqual(genericDraftOptions(getTool("image-resize")!,{pixels:"1200",edge:"Height"}),{pixels:"1200",edge:"Height"});
});

test("generic text recovery refuses recognized credentials and security tools",()=>{
  const json=getTool("json-format")!;
  assert.equal(allowsGenericDraftText(json,'{"resume":42}'),true);
  assert.equal(allowsGenericDraftText(json,'{"apiKey":"example-value"}'),false);
  assert.equal(allowsGenericDraftText(json,'{"password":"example-value"}'),false);
  assert.equal(allowsGenericDraftText(json,"Authorization: Bearer fake-synthetic-token"),false);
  assert.equal(allowsGenericDraftText(json,"-----BEGIN PRIVATE KEY-----"),false);
  assert.equal(allowsGenericDraft(getTool("hash")!),false);
  assert.equal(allowsGenericDraftText(getTool("hash")!,"synthetic"),false);
});
