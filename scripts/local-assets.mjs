import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
const require = createRequire(import.meta.url);
const base = dirname(require.resolve("tesseract.js"));
const core = dirname(createRequire(require.resolve("tesseract.js")).resolve("tesseract.js-core"));
mkdirSync("public/engines", { recursive: true });
for (const [source, name] of [
  [resolve(base, "../LICENSE.md"), "tesseract-license.txt"],
  [resolve(core, "LICENSE"), "ocr-core-license.txt"],
  [resolve(dirname(require.resolve("@embedpdf/pdfium")), "../LICENSE.pdfium"), "pdfium-license.txt"],
  [resolve(dirname(require.resolve("@embedpdf/pdfium")), "../LICENSE"), "embedpdf-license.txt"],
  [resolve(base, "../dist/worker.min.js"), "worker.min.js"],
  [resolve(core, "tesseract-core-lstm.wasm.js"), "tesseract-core-lstm.wasm.js"],
  [
    resolve(dirname(require.resolve("@tesseract.js-data/eng")), "4.0.0_best_int/eng.traineddata.gz"),
    "eng.traineddata.gz",
  ],
  [resolve(dirname(require.resolve("@embedpdf/pdfium")), "pdfium.wasm"), "pdfium.wasm"],
])
  copyFileSync(source, "public/engines/" + name);
