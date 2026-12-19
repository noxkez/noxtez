import {test} from "node:test";
import assert from "node:assert/strict";
import {planVideo,readVideoWebmTracks} from "../src/engine/video-transcode";

test("preserves aspect, orientation and never upscales; dimensions are even",()=>{
  const options={resolution:720,quality:"balanced",keepAudio:true} as const;
  const landscape=planVideo({width:1920,height:1080,seconds:30},options);
  assert.deepEqual([landscape.width,landscape.height],[1280,720]);
  const portrait=planVideo({width:1080,height:1920,seconds:30},options);
  assert.deepEqual([portrait.width,portrait.height],[720,1280]);
  const smallest=planVideo({width:125,height:91,seconds:10},options);
  assert.deepEqual([smallest.width,smallest.height],[124,90]);
  assert.throws(()=>planVideo({width:4000,height:2160,seconds:5},options),/1920/);
  assert.throws(()=>planVideo({width:640,height:360,seconds:121},options),/2 minutes/);
  assert.throws(()=>planVideo({width:640,height:360,seconds:Infinity},options),/2 minutes/);
});
test("target estimate reserves audio and rejects infeasible amounts",()=>{
  const video={width:1920,height:1080,seconds:42};
  const opts={resolution:720,quality:"balanced",targetBytes:5_000_000} as const;
  const keep=planVideo(video,{...opts,keepAudio:true}),mute=planVideo(video,{...opts,keepAudio:false});
  assert.equal(keep.audioBps,96_000);
  assert.equal(mute.audioBps,0);
  assert.equal(mute.videoBps-keep.videoBps,96_000);
  assert.ok(keep.estimatedBytes<=5_000_000);
  assert.throws(()=>planVideo(video,{...opts,keepAudio:true,targetBytes:100_000}),/too small/);
  assert.throws(()=>planVideo(video,{...opts,keepAudio:true,targetBytes:NaN}),/estimated target/);
  assert.throws(()=>planVideo({...video,seconds:120},{resolution:"original",quality:"detail",keepAudio:true}),/40 MB/);
});
test("rejects fake or truncated track headers instead of reporting a successful encoding",async()=>{
  await assert.rejects(()=>readVideoWebmTracks(new Blob(["not a video"])),/invalid WebM/);
  const truncated=new Blob([new Uint8Array([0x1a,0x45,0xdf,0xa3,0x80,0x18,0x53,0x80,0x67,0xff,0x16,0x54,0xae,0x6b,0x40,0x20])]);
  await assert.rejects(()=>readVideoWebmTracks(truncated),/could not be verified/);
});
