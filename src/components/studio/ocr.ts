import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  PDFDocument,
  StandardFonts,
  beginText,
  endText,
  pushGraphicsState,
  popGraphicsState,
  setTextRenderingMode,
  TextRenderingMode,
  setFontAndSize,
  setTextMatrix,
  showText,
} from "pdf-lib";

export async function recognize(
  doc: PDFDocument,
  pdf: PDFDocumentProxy,
  report: (v: string) => void,
  signal: AbortSignal,
) {
  const { createWorker, OEM, PSM } = await import("tesseract.js");
  const root = location.origin + "/engines";
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const allowed = new Set(font.getCharacterSet());
  const worker = await createWorker("eng", OEM.LSTM_ONLY, {
    workerPath: root + "/worker.min.js",
    corePath: root + "/tesseract-core-lstm.wasm.js",
    langPath: root,
    workerBlobURL: false,
    cacheMethod: "none",
    gzip: true,
  });
  let count = 0,
    skipped = 0;
  try {
    for (let i = 0; i < pdf.numPages; i++) {
      signal.throwIfAborted();
      report("Reading page " + (i + 1) + " of " + pdf.numPages + " on this device…");
      const page = await pdf.getPage(i + 1);
      if ((await page.getTextContent()).items.some((x) => "str" in x && x.str.trim())) {
        skipped++;
        continue;
      }
      const base = page.getViewport({ scale: 1 }),
        scale = Math.min(5, 2250 / Math.max(base.width, base.height));
      const view = page.getViewport({ scale }),
        c = document.createElement("canvas");
      c.width = Math.ceil(view.width);
      c.height = Math.ceil(view.height);
      await page.render({ canvas: c, viewport: view }).promise;
      await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO });
      let result = await worker.recognize(c, {}, { blocks: true });
      if (!result.data.text.trim()) {
        await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
        result = await worker.recognize(c, {}, { blocks: true });
      }
      c.width = 0;
      const sheet = doc.getPage(i),
        fontName = sheet.node.newFontDictionary(font.name, font.ref);
      const rad = (view.rotation * Math.PI) / 180,
        cos = Math.cos(rad),
        sin = Math.sin(rad);
      sheet.pushOperators(pushGraphicsState(), beginText(), setTextRenderingMode(TextRenderingMode.Invisible));
      for (const block of result.data.blocks ?? [])
        for (const p of block.paragraphs)
          for (const line of p.lines)
            for (const word of line.words) {
              const text = [...word.text]
                .filter((ch) => allowed.has(ch.codePointAt(0)!))
                .join("")
                .trim();
              if (!text) continue;
              const { x0, y0, x1, y1 } = word.bbox;
              const size = Math.max(1, (y1 - y0) / scale);
              const stretch = (x1 - x0) / scale / font.widthOfTextAtSize(text, size);
              if (!Number.isFinite(stretch) || stretch <= 0) continue;
              const [x, y] = view.convertToPdfPoint(x0, y1);
              sheet.pushOperators(
                setFontAndSize(fontName, size),
                setTextMatrix(stretch * cos, stretch * sin, -sin, cos, x, y),
                showText(font.encodeText(text)),
              );
              count++;
            }
      sheet.pushOperators(endText(), popGraphicsState());
    }
    if (!count)
      throw Error(
        skipped === pdf.numPages
          ? "These pages already contain selectable text."
          : "No English text found. Try a clearer scan.",
      );
    return (
      "Added " +
      count +
      " recognized words. Skipped " +
      skipped +
      " pages with existing text. Check recognition accuracy before sharing."
    );
  } finally {
    await worker.terminate();
  }
}
