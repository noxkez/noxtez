import test from "node:test";
import assert from "node:assert/strict";
import {evenlySpacedTimes,fitVideoFrame,videoOutputStem,videoSheetLayout,videoTimeLabel} from "../src/engine/video-inspection";

test("video stills sample the middle of each interval and never seek past duration",()=>{
  assert.deepEqual(evenlySpacedTimes(10,{start:2,end:10,count:4,columns:2}),[3,5,7,9]);
  assert.deepEqual(evenlySpacedTimes(.4,{start:0,end:.4,count:1,columns:1}),[.2]);
  for(const bad of [{count:25},{count:1.5},{columns:7},{start:-1},{start:10},{end:11},{end:NaN}]){
    assert.throws(()=>evenlySpacedTimes(10,{start:0,end:10,count:4,columns:2,...bad}),/valid time range/);
  }
});
test("video timestamps, output names and frame geometry are precise and bounded",()=>{
  assert.equal(videoTimeLabel(59.9999),"00:01:00.000");
  assert.equal(videoTimeLabel(3601.125),"01:00:01.125");
  assert.equal(videoOutputStem("../../Clip of Café.webm"),"Clip-of-Caf");
  assert.deepEqual(fitVideoFrame(1920,1080,320,240),{width:320,height:180});
  assert.deepEqual(fitVideoFrame(1080,1920,320,240),{width:135,height:240});
  assert.deepEqual(fitVideoFrame(128,72,320,240),{width:128,height:72});
});

test("a 24-frame one-column mobile sheet stays below the browser canvas height cap",()=>{
  const layout=videoSheetLayout(1080,1920,24,1);
  assert.ok(layout.height<=4096);
  assert.ok(layout.frameWidth>=154);
  assert.equal(layout.cellHeight-layout.tile.height,29);
  assert.ok(layout.tile.height>100);
});
