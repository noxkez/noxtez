import assert from "node:assert/strict";
import test from "node:test";
import {validateClip,withWebmDuration} from "../src/engine/video-clip";

test("clip range must lie within a known source and fit the bounds",()=>{
  assert.equal(validateClip(0.75,1.25,3),.5);
  assert.equal(validateClip(60,90,120),30);
  assert.throws(()=>validateClip(2,3,2.9),/within the source/);
  assert.throws(()=>validateClip(0,0.49,2),/0.5 and 30/);
  assert.throws(()=>validateClip(0,30.01,90),/0.5 and 30/);
  assert.throws(()=>validateClip(0,1,Infinity),/known duration/);
});

test("adds a duration to unindexed streaming WebM without changing the media bytes",async()=>{
  const head=[0x1a,0x45,0xdf,0xa3,0x80,0x18,0x53,0x80,0x67,0xff];
  const info=[0x15,0x49,0xa9,0x66,0x87,0x2a,0xd7,0xb1,0x83,0x0f,0x42,0x40];
  const cluster=[0x1f,0x43,0xb6,0x75,0x83,0xe7,0x81,0x00];
  const source=new Blob([new Uint8Array([...head,...info,...cluster])],{type:"video/webm"});
  const fixed=await withWebmDuration(source,625);
  const data=new Uint8Array(await fixed.arrayBuffer());
  assert.equal(data.length,head.length+info.length+11+cluster.length);
  assert.equal(data[head.length+4],0x92);
  assert.deepEqual([...data.slice(head.length+info.length,head.length+info.length+3)],[0x44,0x89,0x88]);
  assert.equal(new DataView(data.buffer).getFloat64(head.length+info.length+3),625);
  assert.deepEqual([...data.slice(-cluster.length)],cluster);
  assert.equal(await withWebmDuration(fixed,625),fixed);
});

test("leaves indexed WebM unchanged and rejects unrelated bytes",async()=>{
  const indexed=new Blob([new Uint8Array([0x1a,0x45,0xdf,0xa3,0x80,0x18,0x53,0x80,0x67,0xff,0x11,0x4d,0x9b,0x74,0x80])]);
  assert.equal(await withWebmDuration(indexed,1000),indexed);
  await assert.rejects(withWebmDuration(new Blob(["not a movie"]),1000),/not produce valid WebM/);
});
