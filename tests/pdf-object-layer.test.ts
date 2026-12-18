import test from "node:test";
import assert from "node:assert/strict";
import {PDFDocument,PDFDict,PDFName} from "pdf-lib";
import {composeAdded,hitObject,moveObject,type AddedObject} from "../src/components/studio/pdf-object-layer";

test("managed notes export as PDF objects, move without mutating history and can be removed", async()=>{
  const doc=await PDFDocument.create();
  doc.addPage([400,500]);doc.addPage([400,500]);
  const bytes=await doc.save();
  const geometry={width:400,height:500,rotation:0,scale:1,convertToPdfPoint:(x:number,y:number)=>[x,500-y]};
  const mark:AddedObject={id:1,page:1,geometry,action:{kind:"Note",points:[[.25,.25]],value:"Comment",ink:"#663399",index:-1,command:"add",size:16}};
  assert.equal(hitObject([mark],[.263,.266]),mark);
  assert.equal(hitObject([mark],[.7,.7]),undefined);
  const moved=moveObject(mark,.1,.1);
  assert.deepEqual(mark.action.points,[[.25,.25]]);
  assert.deepEqual(moved.action.points,[[.35,.35]]);
  const exported=await PDFDocument.load(await composeAdded({bytes,objects:[moved]}));
  assert.equal(exported.getPage(0).node.Annots()?.size()??0,0);
  const note=exported.getPage(1).node.Annots()!.lookup(0,PDFDict);
  assert.equal(note.get(PDFName.of("Subtype"))?.toString(),"/Text");
  assert.match(note.get(PDFName.of("Rect"))!.toString(),/140/);
  assert.equal(await composeAdded({bytes,objects:[]}),bytes);
});
