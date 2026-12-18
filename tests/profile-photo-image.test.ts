import test from "node:test";
import assert from "node:assert/strict";
import { MAX_LOCAL_PROFILE_SOURCE_BYTES,validateLocalProfilePhoto } from "../src/lib/profile-photo-image";

function pngHeader(width:number,height:number,size=24,type="image/png") {
  const header=new DataView(new ArrayBuffer(24));
  header.setUint32(0,0x89504e47);header.setUint32(4,0x0d0a1a0a);
  header.setUint32(8,13);header.setUint32(12,0x49484452);header.setUint32(16,width);header.setUint32(20,height);
  return new File([header.buffer,new Uint8Array(size-24)],"fixture.png",{type});
}

test("larger locally selected raster sources use actual bytes, not a possibly blank type",async()=>{
  assert.equal(await validateLocalProfilePhoto(pngHeader(2400,1800,5_000_000,"")),"image/png");
  assert.equal(await validateLocalProfilePhoto(pngHeader(4000,4000,MAX_LOCAL_PROFILE_SOURCE_BYTES)), "image/png");
});

test("oversize, forged types and excessive decode dimensions never reach the decoder",async()=>{
  await assert.rejects(validateLocalProfilePhoto(pngHeader(2400,1800,MAX_LOCAL_PROFILE_SOURCE_BYTES+1)),/10 MB/);
  await assert.rejects(validateLocalProfilePhoto(new File(["<svg/>"],"fake.png",{type:"image/png"})),/valid PNG/);
  await assert.rejects(validateLocalProfilePhoto(pngHeader(4000,4001)),/16 megapixels/);
  await assert.rejects(validateLocalProfilePhoto(pngHeader(9000,4)),/16 megapixels/);
});
