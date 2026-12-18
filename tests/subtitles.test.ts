import assert from "node:assert/strict";
import test from "node:test";
import {convertSubtitles,parseSubtitleEditTime,formatSubtitleEditTime} from "../src/engine/subtitles";

const srt = "1\n00:00:01,050 --> 00:00:02,500\nनमस्ते • తెలుగు\nಕನ್ನಡ • தமிழ்\n\n2\n00:00:02,500 --> 00:00:04,000\nこんにちは\n";
const vtt = "WEBVTT\n\n1\n00:00:01.050 --> 00:00:02.500\nनमस्ते • తెలుగు\nಕನ್ನಡ • தமிழ்\n\n2\n00:00:02.500 --> 00:00:04.000\nこんにちは\n";

test("round-trips multilingual captions with BOM and CRLF", () => {
  const result = convertSubtitles("\uFEFF"+srt.replace(/\n/g,"\r\n"),"vtt");
  assert.equal(result.text,vtt);
  assert.equal(result.cueCount,2);
  assert.equal(result.overlaps,0);
  assert.deepEqual(result.warnings,[]);
  assert.equal(convertSubtitles(result.text,"srt").text,srt);
});

test("applies exact positive and negative offsets and guards zero", () => {
  assert.match(convertSubtitles(srt,"vtt",950).text,/00:00:02\.000 --> 00:00:03\.450/);
  assert.match(convertSubtitles(srt,"srt",-1050).text,/00:00:00,000 --> 00:00:01,450/);
  assert.throws(()=>convertSubtitles(srt,"srt",-1051),/before 00:00:00/);
  assert.throws(()=>convertSubtitles(srt,"srt",1.5),/whole number/);
  assert.throws(()=>convertSubtitles(srt,"srt",Number.MAX_SAFE_INTEGER),/too large/);
});

test("reads short WebVTT timestamps, preserves cue settings in VTT, and warns in SRT", () => {
  const styled = "WEBVTT\n\nNOTE example\ncomment\n\nfirst\n00:01.000 --> 00:03.000 align:start\nHello\n\n00:02.000 --> 00:04.000\nWorld\n";
  assert.match(convertSubtitles(styled,"vtt",1).text,/00:00:01\.001 --> 00:00:03\.001 align:start/);
  const result = convertSubtitles(styled,"srt");
  assert.equal(result.overlaps,1);
  assert.equal(result.warnings.length,1);
  assert.ok(!result.text.includes("align:start"));
  assert.match(result.text,/00:00:01,000 --> 00:00:03,000/);
});

test("rejects missing cue breaks, reversed times, invalid timestamps and empty payloads", () => {
  assert.throws(()=>convertSubtitles(srt.replace("00:00:01,050","00:70:01,050"),"vtt"),/Invalid timestamp/);
  assert.throws(()=>convertSubtitles(srt.replace("00:00:02,500","00:00:00,500"),"vtt"),/end must follow start/);
  assert.throws(()=>convertSubtitles(srt.replace("\n\n2","\n2"),"vtt"),/unexpected timing arrow/);
  assert.throws(()=>convertSubtitles("1\n00:00:00,000 --> 00:00:01,000","vtt"),/text is missing/);
  assert.throws(()=>convertSubtitles("WEBVTT\n\n","srt"),/No subtitle cues/);
  assert.throws(()=>convertSubtitles("WEBVTT\n00:00.000 --> 00:01.000\nhi","srt"),/blank line/);
  assert.throws(()=>convertSubtitles("WEBVTT\n\n00:00.000 --> 00:03.000\n<00:01.000>hi","srt"),/inline WebVTT timestamps/);
});

test("flags overlaps, short cues, fast text and excess lines without changing regional captions", () => {
  const captions = "1\n00:00:00,000 --> 00:00:00,500\nక नमस्ते\nಕನ್ನಡ\nதமிழ்\n\n2\n00:00:00,400 --> 00:00:05,000\n<i>नमस्ते</i> &nbsp;\n";
  const result = convertSubtitles(captions, "vtt", 1000, 10);
  assert.equal(result.overlaps,1);
  assert.equal(result.quality.short,1);
  assert.equal(result.quality.fast,1);
  assert.equal(result.quality.tooManyLines,1);
  assert.equal(result.quality.total,2);
  assert.equal(result.quality.rows[0].at,"00:00:01.000");
  assert.doesNotMatch(result.quality.rows[1].issues.join(" "),/Fast/);
  assert.match(result.text,/క नमस्ते\nಕನ್ನಡ\nதமிழ்/);
  assert.match(result.text,/<i>नमस्ते<\/i> &nbsp;/);
  assert.throws(()=>convertSubtitles(captions,"vtt",0,0),/reading-speed limit/);
});

test("flags no more than 100 cue details while keeping exact totals", () => {
  const captions=Array.from({length:101},(_,i)=>String(i+1)+"\n00:00:01,000 --> 00:00:01,500\nதமிழ்").join("\n\n");
  const result=convertSubtitles(captions,"srt");
  assert.equal(result.quality.total,101);
  assert.equal(result.quality.rows.length,100);
});


test("offers Subtitle Studio only for detected caption files", async()=>{
  const {inspectFile,supportsInspectedFile}=await import("../src/lib/files");
  const {getTool}=await import("../src/lib/catalog");
  const tool=getTool("subtitle-studio")!;
  for(const [format,file] of [
    ["SRT",new File(["1\n00:00:01,000 --> 00:00:04,000\nతెలుగు\n"],"captions.srt")],
    ["VTT",new File(["WEBVTT\n\n00:00:01.000 --> 00:00:04.000\nKannada\n"],"captions.vtt")]
  ] as const){
    const inspected=await inspectFile(file);
    assert.equal(inspected.format,format);
    assert.equal(supportsInspectedFile(tool,file,inspected),true);
  }
  const fake=new File(["I am not a cue"],"not-captions.srt");
  assert.equal(supportsInspectedFile(tool,fake,await inspectFile(fake)),false);
});

test("two-point sync corrects drift with exact rounded milliseconds and keeps the caption content",()=>{
  const source="1\n00:00:01,000 --> 00:00:02,000\nதமிழ்\n\n2\n00:00:03,000 --> 00:00:04,000\nతెలుగు • ಕನ್ನಡ • हिन्दी\n";
  const anchors={sourceStart:1000,sourceEnd:4000,targetStart:2000,targetEnd:6000};
  const result=convertSubtitles(source,"vtt",0,20,{anchors});
  assert.deepEqual(result.cues.map(cue=>[cue.start,cue.end]),[[2000,3333],[4667,6000]]);
  assert.match(result.text,/00:00:04.667 --> 00:00:06.000\nతెలుగు • ಕನ್ನಡ • हिन्दी/);
  assert.throws(()=>convertSubtitles(source,"vtt",1,20,{anchors}),/either a fixed offset/);
  assert.throws(()=>convertSubtitles(source,"vtt",0,20,{anchors:{...anchors,targetEnd:100}}),/second anchor/);
  assert.throws(()=>convertSubtitles(source,"vtt",0,20,{anchors:{sourceStart:2000,sourceEnd:4000,targetStart:0,targetEnd:4000}}),/before 00:00:00/);
  assert.equal(parseSubtitleEditTime("00:00:02,250"),2250);
  assert.equal(parseSubtitleEditTime("00:02.250"),2250);
  assert.equal(formatSubtitleEditTime(2250),"00:00:02.250");
  assert.throws(()=>parseSubtitleEditTime("1s"),/Invalid timestamp/);
});

test("cue edits target only the final timeline and reject unsafe output",()=>{
  const result=convertSubtitles(srt,"srt",500,20,{cueTimes:{2:{start:2400,end:2999}}});
  assert.deepEqual(result.cues.map(cue=>[cue.start,cue.end]),[[1550,3000],[2400,2999]]);
  assert.equal(result.overlaps,1);
  assert.match(result.text,/00:00:02,400 --> 00:00:02,999\nこんにちは/);
  assert.throws(()=>convertSubtitles(srt,"srt",500,20,{cueTimes:{2:{start:1500,end:2999}}}),/start times must be in order/);
  assert.throws(()=>convertSubtitles(srt,"srt",500,20,{cueTimes:{2:{start:2400,end:2300}}}),/end must follow start/);
});

test("quality CSV includes every flagged cue with spreadsheet-safe timestamps",()=>{
  const source=Array.from({length:105},(_,i)=>String(i+1)+"\n00:00:01,000 --> 00:00:01,500\n=தமிழ்").join("\n\n");
  const result=convertSubtitles(source,"srt");
  assert.equal(result.quality.rows.length,100);
  assert.equal(result.qaCsv.trim().split("\r\n").length,106);
  assert.match(result.qaCsv,/\r\n105,00:00:01.000,00:00:01.500,500,"Overlaps an earlier cue; Short cue: 500 ms"/);
  assert.doesNotMatch(result.qaCsv,/தமிழ்/);
});
