import { degrees, PDFDocument, type PDFImage } from "pdf-lib";
import { numeric,outputFile, type ToolRequest, type ToolOutput } from "./types";
import { inspectRaster } from "./raster";

const pdfBlob = async (doc: PDFDocument) => new Blob([new Uint8Array(await doc.save())], { type: "application/pdf" });
async function webpPdfImage(doc: PDFDocument, file: File) {
  const bitmap = await createImageBitmap(file);
  try {
    // A4 output does not need a full-resolution intermediate PNG.
    const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
    const canvas = new OffscreenCanvas(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable.");
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const png = await canvas.convertToBlob({ type: "image/png" });
    return await doc.embedPng(await png.arrayBuffer());
  } finally { bitmap.close(); }
}
async function openPdf(file: File) {
  let doc: PDFDocument;
  try { doc = await PDFDocument.load(await file.arrayBuffer(), { throwOnInvalidObject: true, updateMetadata: false }); }
  catch { throw new Error("Unable to read " + file.name + ". Use an unencrypted, valid PDF."); }
  if (doc.getPageCount() < 1 || doc.getPageCount() > 500) throw new Error("Each PDF must contain from 1 to 500 pages.");
  return doc;
}

export function pageIndices(raw: string, count: number, required = false) {
  if (!raw.trim()) {
    if (required) throw new Error("Enter the pages you want to keep, in the desired order.");
    return Array.from({ length: count }, (_,index) => index);
  }
  const pages = new Set<number>();
  for (const token of raw.split(",")) {
    const match = token.trim().match(/^([1-9]\d*)(?:\s*-\s*([1-9]\d*))?$/);
    const first = Number(match?.[1]), last = Number(match?.[2] ?? first);
    if (!match || last < first || last > count) throw new Error("Use page numbers and ascending ranges between 1 and " + count + ".");
    for (let page = first; page <= last; page++) {
      if (pages.has(page)) throw new Error("Include each page at most once.");
      pages.add(page);
    }
  }
  return [...pages].map(page => page - 1);
}
async function copies(source: PDFDocument, pages: number[]) {
  const output = await PDFDocument.create();
  for (const page of await output.copyPages(source, pages)) output.addPage(page);
  return output;
}
export async function runPdf({ id, files, values }: ToolRequest): Promise<ToolOutput> {
  if (id === "pdf-merge") {
    if (files.length < 2) throw new Error("Choose at least two PDF files.");
    const doc = await PDFDocument.create();
    for (const file of files) {
      const source = await openPdf(file);
      if (doc.getPageCount() + source.getPageCount() > 500) throw new Error("The merged PDF is limited to 500 pages.");
      for (const page of await doc.copyPages(source, source.getPageIndices())) doc.addPage(page);
    }
    return outputFile("merged.pdf", await pdfBlob(doc));
  }
  if (id === "image-to-pdf") {
    const doc = await PDFDocument.create();
    for (const file of files) {
      const info = await inspectRaster(file);
      let image: PDFImage;
      try {
        if (info.format === "WebP") image = await webpPdfImage(doc, file);
        else {
          const buffer = await file.arrayBuffer();
          image = info.format === "PNG" ? await doc.embedPng(buffer) : await doc.embedJpg(buffer);
        }
      }
      catch { throw new Error("Unable to decode " + file.name + "."); }
      const page = doc.addPage([595.28,841.89]);
      const { width, height } = image.scaleToFit(547.28,793.89);
      page.drawImage(image,{ width, height, x: (595.28-width)/2, y: (841.89-height)/2 });
    }
    return outputFile("images.pdf", await pdfBlob(doc));
  }
  const source = await openPdf(files[0]);
  if(id==="pdf-delete"){
    const remove=pageIndices(values.pages,source.getPageCount(),true);
    if(remove.length===source.getPageCount())throw Error("Keep at least one page.");
    for(const index of remove.sort((a,b)=>b-a)) source.removePage(index);
    return outputFile("remaining.pdf",await pdfBlob(source));
  }
  if(id==="pdf-metadata"){
    source.setTitle(values.Title);source.setSubject(values.Subject);source.setAuthor(values.Author);
    return outputFile("properties.pdf",await pdfBlob(source));
  }
  if(id==="pdf-watermark"||id==="pdf-number"){
    const watermark=id==="pdf-watermark";
    if(watermark && !/^[\x20-\x7e\xa0-\xff]{1,80}$/.test(values.label.trim()))throw Error("Use 1–80 Latin characters.");
    const start=watermark?0:numeric(values.start,"First page number",0,999999,true);
    const font=await source.embedFont("Helvetica-Bold");
    for(const [i,page] of source.getPages().entries()){
      const label=watermark?values.label.trim():String(i+start);
      const {x,y,width,height}=page.getCropBox();
      const size=Math.min(watermark?60:11,width*0.8/font.widthOfTextAtSize(label,1),height*0.1);
      page.drawText(label,{font,size,x:x+(width-font.widthOfTextAtSize(label,size))/2,y:y+(watermark?(height-size)/2:Math.min(18,height*0.06)),opacity:watermark?0.2:1});
    }
    return outputFile(watermark?"watermarked.pdf":"numbered.pdf",await pdfBlob(source));
  }
  if (id === "pdf-info") {
    const info = { pages: source.getPageCount(), title: source.getTitle() ?? null, author: source.getAuthor() ?? null, subject: source.getSubject() ?? null, creator: source.getCreator() ?? null };
    return { text: JSON.stringify(info,null,2) };
  }
  const indices = pageIndices(values.pages ?? "",source.getPageCount(),id === "pdf-reorder");
  if (id === "pdf-rotate") {
    const angle = Number(values.angle);
    if (![90,180,270].includes(angle)) throw new Error("Choose a valid rotation.");
    for (const index of indices) {
      const page = source.getPage(index);
      page.setRotation(degrees(((page.getRotation().angle + angle) % 360 + 360) % 360));
    }
    return outputFile("rotated.pdf", await pdfBlob(source));
  }
  if (id === "pdf-split" && values.mode === "Individual files") {
    if (indices.length > 20) throw new Error("Create at most 20 individual PDFs per run.");
    const results = [];
    for (const index of indices) results.push({ name: "page-" + (index + 1) + ".pdf", blob: await pdfBlob(await copies(source,[index])) });
    return { files: results };
  }
  return outputFile(id === "pdf-reorder" ? "reordered.pdf" : "selected-pages.pdf", await pdfBlob(await copies(source,indices)));
}

