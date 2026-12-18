import assert from "node:assert/strict";
import {test} from "node:test";
import {jpegLogoBytes,prepareSponsorLogo} from "../src/lib/sponsor-logo";

function pngHeader(width:number,height:number){
  const bytes = new Uint8Array(24), view=new DataView(bytes.buffer);
  view.setUint32(0,0x89504e47);view.setUint32(4,0x0d0a1a0a);
  view.setUint32(8,13);view.setUint32(12,0x49484452);
  view.setUint32(16,width);view.setUint32(20,height);
  return bytes;
}
test("sponsor logo rejects unsupported, spoofed, oversized and unsafe-dimension images before decoding",async()=>{
  const unchanged=globalThis.createImageBitmap;
  await assert.rejects(prepareSponsorLogo(new File(["<svg/>"],"logo.svg",{type:"image/svg+xml"})),/JPEG, PNG or WebP/);
  await assert.rejects(prepareSponsorLogo(new File(["<svg/>"],"logo.png",{type:"image/png"})),/readable still image/);
  await assert.rejects(prepareSponsorLogo(new File([new Uint8Array(10_000_001)],"logo.png",{type:"image/png"})),/10 MB/);
  await assert.rejects(prepareSponsorLogo(new File([pngHeader(5000,4000)],"logo.png",{type:"image/png"})),/16 megapixels/);
  assert.equal(globalThis.createImageBitmap,unchanged);
});
test("sponsor logo accepts a source over 2 MB and shrinks with the original aspect ratio and byte budget",async t=>{
  const drawn:number[][]=[], matte:number[][]=[];
  const canvas={width:0,height:0,getContext:()=>({fillRect:(...args:number[])=>matte.push(args),drawImage:(_bitmap:unknown,...args:number[])=>drawn.push(args)}),
    toDataURL:(_mime:string,quality:number)=>"data:image/jpeg;base64,"+"A".repeat(quality>.8?44_000:16_000)};
  let closed=false;
  Object.defineProperty(globalThis,"document",{value:{createElement:()=>canvas},configurable:true});
  Object.defineProperty(globalThis,"createImageBitmap",{value:async()=>({width:1200,height:600,close(){closed=true;}}),configurable:true});
  t.after(()=>{Reflect.deleteProperty(globalThis,"document");Reflect.deleteProperty(globalThis,"createImageBitmap");});
  const logo=await prepareSponsorLogo(new File([pngHeader(1200,600),new Uint8Array(2_500_000)],"logo.png",{type:"image/png"}));
  assert.deepEqual(drawn,[[0,0,144,72]]);
  assert.deepEqual(matte,[[0,0,144,72]]);
  assert.equal(jpegLogoBytes(logo),12_000);
  assert.equal(closed,true);
  assert.equal(jpegLogoBytes("data:image/jpeg;base64,AA=="),1);
  assert.equal(jpegLogoBytes("data:image/png;base64,AA=="),Infinity);
});
