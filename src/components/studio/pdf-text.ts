import type { WrappedPdfiumModule } from "@embedpdf/pdfium";

export type Run = { id: number; text: string; bounds: number[] };
export type Change = { id: number; text: string };
let loading: Promise<WrappedPdfiumModule> | undefined;
async function start() {
  const [{ init }, response] = await Promise.all([import("@embedpdf/pdfium"), fetch("/engines/pdfium.wasm")]);
  if (!response.ok) throw Error("The local text engine could not load.");
  const wasmBinary = await response.arrayBuffer();
  const mod = await init({ wasmBinary } as Parameters<typeof init>[0]);
  mod.PDFiumExt_Init();
  return mod;
}
export async function textLayer(bytes: Uint8Array, index: number, change?: Change) {
  const lib = await (loading ??= start().catch((e) => {
    loading = undefined;
    throw e;
  }));
  return processPage(lib, bytes, index, change);
}
// All pointers belong to this call. Release the page first and its source buffer last.
export function processPage(lib: WrappedPdfiumModule, bytes: Uint8Array, index: number, change?: Change) {
  const mem = lib.pdfium as typeof lib.pdfium & { HEAPU8: Uint8Array };
  const { malloc, free } = mem.wasmExports;
  const alloc = (n: number) => {
    if (!n || n > 100_000_000) throw Error("Cannot allocate this document.");
    const p = malloc(n);
    if (!p) throw Error("Not enough memory to edit this document.");
    return p;
  };
  const data = alloc(bytes.length);
  let doc = 0,
    page = 0,
    layer = 0,
    writer = 0;
  const runs: Run[] = [];
  try {
    mem.HEAPU8.set(bytes, data);
    doc = lib.FPDF_LoadMemDocument(data, bytes.length, "");
    if (!doc || !(page = lib.FPDF_LoadPage(doc, index)))
      throw Error("This page could not be opened for editing.");
    if (!change) {
      layer = lib.FPDFText_LoadPage(page);
      if (!layer) throw Error("This page has no readable text layer.");
      const ptr = alloc(16);
      try {
        for (let i = 0; i < lib.FPDFPage_CountObjects(page); i++) {
          const obj = lib.FPDFPage_GetObject(page, i);
          if (lib.FPDFPageObj_GetType(obj) !== 1) continue;
          const n = lib.FPDFTextObj_GetText(obj, layer, 0, 0);
          if (n <= 2 || n > 200000) continue;
          const buf = alloc(n);
          try {
            if (!lib.FPDFTextObj_GetText(obj, layer, buf, n)) continue;
            const text = mem.UTF16ToString(buf, n);
            if (!text.trim() || !lib.FPDFPageObj_GetBounds(obj, ptr, ptr + 4, ptr + 8, ptr + 12)) continue;
            const bounds = Array.from(new Float32Array(mem.HEAPU8.buffer, ptr, 4));
            runs.push({ id: i, text, bounds });
          } finally {
            free(buf);
          }
        }
      } finally {
        free(ptr);
      }
      return { runs, bytes };
    }
    const obj = lib.FPDFPage_GetObject(page, change.id);
    if (!obj || lib.FPDFPageObj_GetType(obj) !== 1) throw Error("Select a text object on this page.");
    if (!change.text) {
      if (!lib.FPDFPage_RemoveObject(page, obj)) throw Error("Unable to remove this text.");
      lib.FPDFPageObj_Destroy(obj);
    } else {
      const n = 2 * (change.text.length + 1),
        ptr = alloc(n);
      try {
        mem.stringToUTF16(change.text, ptr, n);
        if (!lib.FPDFText_SetText(obj, ptr)) throw Error("The existing font does not support the replacement.");
      } finally {
        free(ptr);
      }
    }
    if (!lib.FPDFPage_GenerateContent(page)) throw Error("Could not regenerate this page.");
    writer = lib.PDFiumExt_OpenFileWriter();
    if (!writer || !lib.FPDF_SaveAsCopy(doc, writer, 2)) throw Error("Could not save the edited text.");
    const n = lib.PDFiumExt_GetFileWriterSize(writer),
      p = alloc(n);
    try {
      lib.PDFiumExt_GetFileWriterData(writer, p, n);
      const output = mem.HEAPU8.slice(p, p + n);
      if (output[0] !== 37) throw Error("The edited document was invalid.");
      return { runs, bytes: output };
    } finally {
      free(p);
    }
  } finally {
    if (writer) lib.PDFiumExt_CloseFileWriter(writer);
    if (layer) lib.FPDFText_ClosePage(layer);
    if (page) lib.FPDF_ClosePage(page);
    if (doc) lib.FPDF_CloseDocument(doc);
    free(data);
  }
}
