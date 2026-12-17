import assert from "node:assert/strict";
import test from "node:test";
import {convertSubtitles} from "../src/engine/subtitles";

const srt = "1\n00:00:01,050 --> 00:00:02,500\nनमस्ते • مرحبا\nSecond line\n\n2\n00:00:02,500 --> 00:00:04,000\nこんにちは\n";
const vtt = "WEBVTT\n\n1\n00:00:01.050 --> 00:00:02.500\nनमस्ते • مرحبا\nSecond line\n\n2\n00:00:02.500 --> 00:00:04.000\nこんにちは\n";

test("round-trips multilingual captions with BOM and CRLF", () => {
  const result = convertSubtitles("\uFEFF"+srt.replace(/\n/g,"\r\n"),"vtt");
  assert.deepEqual(result,{text:vtt,cueCount:2,overlaps:0,warnings:[]});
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
