import test from "node:test";
import assert from "node:assert/strict";
import {inspectFile} from "../src/lib/files";
import {canDecodeTrayThumbnail,trayFileDetails,trayRasterMime} from "../src/lib/tray-preview";

test("file details expose only the detected format, actual byte count and optional PDF header version",async()=>{
  const pdf=new File(["%PDF-2.0\n"],"sample.pdf");
  const result=await inspectFile(pdf);
  assert.equal(result.format,"PDF");
  assert.equal(result.pdfVersion,"2.0");
  assert.equal(trayFileDetails(pdf,result),"PDF 2.0 · 9 B");
  assert.equal(trayRasterMime(pdf,result),undefined);
  assert.equal(trayFileDetails({size:0},{format:null,label:"Empty file",issue:"empty"}),"Empty file");
  assert.equal(trayFileDetails({size:177},{format:null,label:"Unsupported file type",issue:"unsupported"}),"Unsupported file type · 177 B");
});

test("the thumbnail types are safe raster only, regardless of upload MIME or extension",async()=>{
  const forged=new File(["<!DOCTYPE html><script>console.log('not a raster')</script>"],"forged.png",{type:"image/png"});
  assert.equal(trayRasterMime(forged,await inspectFile(forged)),undefined);
  const jpg=new File([new Uint8Array([255,216,255])],"photo.bin",{type:"text/html"});
  assert.equal(trayRasterMime(jpg,await inspectFile(jpg)),"image/jpeg");
  assert.equal(trayRasterMime({size:13_000_000},{format:"JPEG",label:"JPEG"}),undefined);
  for(const format of ["HTML","PDF","DOCX"] as const)
    assert.equal(trayRasterMime({size:42},{format,label:format}),undefined);
});

test("RIFF container types use raw byte offsets, not decoded text indexes",async()=>{
  const file=(kind:string)=>new File([new Uint8Array([82,73,70,70,0xc2,0xa9,0,0,...Array.from(kind,c=>c.charCodeAt(0))])],"example");
  const wav=await inspectFile(file("WAVE"));
  const webp=file("WEBP");
  assert.equal(wav.format,"AUDIO");
  assert.equal(trayRasterMime(webp,await inspectFile(webp)),"image/webp");
});

test("thumbnail dimensions are bounded from raster headers before the browser decodes pixels",async()=>{
  const signature=[0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,0,0,0,13,0x49,0x48,0x44,0x52];
  const png=(width:number,height:number)=>{
    const bytes=new Uint8Array(24);
    bytes.set(signature);
    const view=new DataView(bytes.buffer);
    view.setUint32(16,width);
    view.setUint32(20,height);
    return new File([bytes],"test.png");
  };
  assert.equal(await canDecodeTrayThumbnail(png(4000,3000),"image/png"),true);
  assert.equal(await canDecodeTrayThumbnail(png(4000,5000),"image/png"),false);
  assert.equal(await canDecodeTrayThumbnail(png(9000,100),"image/png"),false);
  assert.equal(await canDecodeTrayThumbnail(new File([],"broken.png"),"image/png"),false);
  const jpeg=new File([new Uint8Array([0xff,0xd8,0xff,0xc0,0,8,8,0,16,0,32,1])],"test.jpg");
  assert.equal(await canDecodeTrayThumbnail(jpeg,"image/jpeg"),true);
  const webp=(animated:boolean)=>new File([new Uint8Array([82,73,70,70,22,0,0,0,87,69,66,80,86,80,56,88,10,0,0,0,animated?2:0,0,0,0,15,0,0,31,0,0])],"test.webp");
  assert.equal(await canDecodeTrayThumbnail(webp(false),"image/webp"),true);
  assert.equal(await canDecodeTrayThumbnail(webp(true),"image/webp"),false);
});
