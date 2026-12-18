import test from "node:test";
import assert from "node:assert/strict";
import {inspectRegionalText,regionalTextLimit} from "../src/engine/regional-text";

test("regional text shows scripts without confusing Devanagari for a particular language",()=>{
  const result=inspectRegionalText("తెలుగు ಕನ್ನಡ हिन्दी தமிழ் Latin !");
  assert.deepEqual(new Set(result.scripts.map(row=>row.script)),new Set(["Telugu","Kannada","Devanagari","Tamil","Latin"]));
  assert.equal(result.found,0);
  assert.deepEqual(inspectRegionalText("  12! 😊").scripts,[]);
});
test("inspection reports codepoint locations through CRLF and preserves joiners during NFC",()=>{
  const result=inspectRegionalText("🙂\r\na\u0301\u200d\u00a0\u202e");
  assert.deepEqual(result.markings.map(row=>[row.line,row.column,row.code]),[[2,3,"U+200D"],[2,4,"U+00A0"],[2,5,"U+202E"]]);
  assert.equal(result.normalized,"🙂\r\ná\u200d\u00a0\u202e");
  assert.equal(result.changed,true);
  assert.equal(inspectRegionalText("\u200b".repeat(220)).markings.length,200);
  assert.throws(()=>inspectRegionalText("a".repeat(regionalTextLimit+1)));
});
