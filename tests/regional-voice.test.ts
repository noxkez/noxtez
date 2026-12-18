import test from "node:test";
import assert from "node:assert/strict";
import {matchingLocalVoices,speechLanguages} from "../src/engine/local-voice";

test("regional preview only allows installed voices matching the selected language",()=>{
  const voices=[
    {name:"Remote",lang:"te-IN",localService:false},
    {name:"Generic",lang:"te",localService:true},
    {name:"Exact",lang:"te-IN",localService:true},
    {name:"Hindi",lang:"hi-IN",localService:true},
    {name:"Unexpected",lang:"test",localService:true}
  ];
  assert.deepEqual(matchingLocalVoices(voices,"te").map(voice=>voice.name),["Exact","Generic"]);
  assert.deepEqual(matchingLocalVoices(voices,"ta"),[]);
  assert.deepEqual(matchingLocalVoices(voices,"hi").map(voice=>voice.name),["Hindi"]);
});
test("each example stays in its selected language’s script",()=>{
  for(const [key,pattern] of [["te",/\p{Script=Telugu}/u],["kn",/\p{Script=Kannada}/u],["hi",/\p{Script=Devanagari}/u],["ta",/\p{Script=Tamil}/u]] as const){
    assert.ok(speechLanguages[key].examples.every(text=>pattern.test(text)));
  }
});
