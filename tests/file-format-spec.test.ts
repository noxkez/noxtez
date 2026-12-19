import assert from "node:assert/strict";
import test from "node:test";
import {getTool, searchTools} from "../src/lib/catalog";
import {inspectFile, supportsInspectedFile, toolFileFormatSpec} from "../src/lib/files";

test("picker spells out actual catalog file formats without granting arbitrary inputs", () => {
  const raster = toolFileFormatSpec(getTool("image-resize")!);
  assert.match(raster.label, /JPEG \(JPG\)/);
  assert.deepEqual(raster.accept?.split(",").sort(), [".jpeg", ".jpg", ".png", ".webp"]);
  assert.equal(raster.browserDependent, false);
  assert.equal(toolFileFormatSpec(getTool("pdf-merge")!).accept, ".pdf");
  assert.equal(toolFileFormatSpec(getTool("xlsx-to-csv")!).accept, ".xlsx");
  assert.equal(toolFileFormatSpec(getTool("docx-text-extractor")!).accept, ".docx");
  assert.equal(toolFileFormatSpec(getTool("checksum")!).accept, undefined);
  assert.equal(toolFileFormatSpec(getTool("percentage")!).label, "Options");
});

test("picker format labels and validation agree on comma-only and regional CSV support", async () => {
  const commaOnly = getTool("csv-studio")!;
  const regional = getTool("csv-append")!;
  assert.equal(toolFileFormatSpec(commaOnly).accept, ".csv");
  assert.equal(toolFileFormatSpec(regional).accept, ".csv,.tsv,.psv");
  assert.match(toolFileFormatSpec(regional).label, /TSV, PSV/);
  const tsv = new File(["name\tcount\nNoxtez\t5"], "table.tsv");
  const inspected = await inspectFile(tsv);
  assert.equal(supportsInspectedFile(commaOnly, tsv, inspected), false);
  assert.equal(supportsInspectedFile(regional, tsv, inspected), true);
});

test("video and audio formats disclose codec limitations and don't share unrelated suffixes", () => {
  for (const id of ["video-compress", "video-frame", "video-clip"]) {
    const video = toolFileFormatSpec(getTool(id)!);
    assert.ok(video.browserDependent);
    assert.match(video.label, /MP4, WebM/);
    assert.ok(video.accept?.split(",").includes(".mp4"));
    assert.ok(!video.accept?.split(",").includes(".mp3"));
  }
  const audio = toolFileFormatSpec(getTool("audio-trim")!);
  assert.ok(audio.browserDependent);
  assert.match(audio.label, /MP3, WAV, M4A/);
  assert.ok(audio.accept?.split(",").includes(".mp3"));
  assert.ok(!audio.accept?.split(",").includes(".mp4"));
});


test("format suffixes can find matching tools without advertising them for unrelated inputs", () => {
  assert.ok(searchTools("mp3", undefined, 30).some(tool => tool.id === "audio-trim"));
  assert.ok(searchTools("mp4", undefined, 30).some(tool => tool.id === "video-compress"));
  assert.ok(searchTools("jpeg", undefined, 30).some(tool => tool.id === "image-to-pdf"));
  assert.ok(!searchTools("mp3", undefined, 30).some(tool => tool.id === "pdf-merge"));
});
