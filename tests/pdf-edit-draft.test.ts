import assert from "node:assert/strict";
import test from "node:test";
import {MAX_PDF_DRAFT_MARKS,safePdfDraftMarks} from "../src/components/studio/pdf-edit-draft";

const entry=(id:number,changes:Record<string,unknown>={})=>({
  id,page:0,geometry:{runtime:"not persisted"},
  action:{kind:"Add text",points:[[0.1,0.2]],size:16,value:"Draft",ink:"#5b34bd",command:"edit",index:5,preview:"not persisted",...changes},
});

test("PDF draft records retain only validated mark actions, without binary or runtime fields",()=>{
  const filtered=safePdfDraftMarks([
    entry(1),
    entry(1),
    entry(2,{points:[[0.1,Infinity]]}),
    entry(3,{kind:"Signature",picture:"sensitive-image"}),
    entry(4,{kind:"Image",picture:"sensitive-image"}),
    entry(5,{picture:"sensitive-image"}),
    entry(6,{kind:"Highlight",points:[[0.1,0.2],[0.3,0.4]],size:1000000000,ink:"not a color"}),
    {...entry(7),page:800},
  ]);
  assert.deepEqual(filtered.map(mark=>mark.id),[1,6]);
  assert.deepEqual(filtered[0].action,{kind:"Add text",points:[[0.1,0.2]],size:16,value:"Draft",ink:"#5b34bd",command:"add",index:-1});
  assert.equal(filtered[1].action.size,16);
  assert.equal(filtered[1].action.ink,"#5b34bd");
  assert.doesNotMatch(JSON.stringify(filtered),/sensitive-image|runtime|preview/);
});
test("PDF draft annotation count and text lengths are bounded",()=>{
  const result=safePdfDraftMarks(Array.from({length:100},(_,i)=>entry(i+1,{value:"x".repeat(2500)})));
  assert.equal(result.length,MAX_PDF_DRAFT_MARKS);
  assert.ok(result.every(mark=>mark.action.value.length===2000));
});
