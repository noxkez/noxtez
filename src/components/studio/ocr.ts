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
  let count = 0, omitted = 0;
  const skippedPages:number[] = [], textPages:string[] = [];
  let remaining = 500_000, truncated = false;
  try {
    for (let i = 0; i < pdf.numPages; i++) {
      signal.throwIfAborted();
      report("Reading page " + (i + 1) + " of " + pdf.numPages + " on this device…");
      const page = await pdf.getPage(i + 1);
      if ((await page.getTextContent()).items.some((x) => "str" in x && x.str.trim())) {
        skippedPages.push(i+1);
        continue;
      }
      const base = page.getViewport({ scale: 1 }),
        scale = Math.min(5, 2250 / Math.max(base.width, base.height));
      const view = page.getViewport({ scale }),
        c = document.createElement("canvas");
      c.width = Math.ceil(view.width);
      c.height = Math.ceil(view.height);
      const result = await (async () => {
        try {
          await page.render({ canvas: c, viewport: view }).promise;
          signal.throwIfAborted();
          await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO });
          const automatic = await worker.recognize(c, {}, { blocks: true });
          signal.throwIfAborted();
          if (automatic.data.text.trim()) return automatic;
          await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
          return await worker.recognize(c, {}, { blocks: true });
        } finally {
          c.width = 0;
        }
      })();
      signal.throwIfAborted();
      const raw = result.data.text.trim();
      if (raw) {
        const prefix = "Page " + (i + 1) + "\n";
        if (remaining > prefix.length + 2) {
          const limit = remaining - prefix.length - 2;
          let excerpt = raw.slice(0, limit);
          if (/[\uD800-\uDBFF]$/.test(excerpt)) excerpt = excerpt.slice(0,-1);
          textPages.push(prefix + excerpt);
          remaining -= prefix.length + excerpt.length + 2;
          if (excerpt.length < raw.length) truncated = true;
        } else truncated = true;
      }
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
              const text = word.text.trim();
              if (!text) continue;
              // Do not silently turn partially encodable words into different words.
              if ([...text].some(ch => !allowed.has(ch.codePointAt(0)!))) {
                omitted++;
                continue;
              }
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
    if (!count && !textPages.length)
      throw Error(
        skippedPages.length === pdf.numPages
          ? "These pages already contain selectable text."
          : "No English text found. Try a clearer scan.",
      );
    const skipped = skippedPages.length
      ? " Skipped pages " + skippedPages.join(", ") + " because they already contain selectable text; scanned areas on those pages were not recognized."
      : "";
    const encoding = omitted
      ? " " + omitted + " word(s) could not be added to the PDF; use the text export for the original OCR output."
      : "";
    return {
      addedWords: count,
      text: textPages.join("\n\n"),
      message: (count ? "Added " + count + " recognized words." : "No searchable words added; the PDF was not changed.") +
        skipped + encoding + (truncated ? " Text export reached its 500,000-character limit." : "") +
        " Check recognition accuracy before sharing.",
    };
  } finally {
    await worker.terminate();
  }
}
