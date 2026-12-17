import test from "node:test";
import assert from "node:assert/strict";
import { init } from "@embedpdf/pdfium";
import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import { processPage } from "../src/components/studio/pdf-text";
test("Existing PDF text is replaced and deleted without covering the original", async () => {
  const wasmBinary = await readFile("public/engines/pdfium.wasm");
  const lib = await init({ wasmBinary } as Parameters<typeof init>[0]);
  lib.PDFiumExt_Init();
  const doc = await PDFDocument.create();
  const p = doc.addPage([350, 450]);
  p.drawText("Test Suite", { x: 50, y: 100, size: 28 });
  p.drawText("Keep this", { x: 50, y: 200 });
  const bytes = await doc.save();
  const [r] = processPage(lib, bytes, 0).runs;
  assert.equal(r.text, "Test Suite");
  const changed = processPage(lib, bytes, 0, { id: r.id, text: "Hello World" }).bytes;
  const runs = processPage(lib, changed, 0).runs;
  assert.deepEqual(
    runs.map((x) => x.text),
    ["Hello World", "Keep this"],
  );
  const deleted = processPage(lib, changed, 0, { id: runs[0].id, text: "" }).bytes;
  assert.deepEqual(
    processPage(lib, deleted, 0).runs.map((x) => x.text),
    ["Keep this"],
  );
  assert.equal((await PDFDocument.load(deleted)).getPageCount(), 1);
});
