import {PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, PDFRef, PDFHexString, PDFString, PDFNumber, PDFBool, type PDFObject} from "pdf-lib";
import {MAX_FILE_BYTES, detectFile, fileSize} from "@/lib/files";
import {inspectRaster} from "./raster";
import {repackPdf} from "./pdf-compress";

type MediaKind = "image" | "pdf";
type Option = string | number | boolean;
export type MediaStep = {id:string;options?:Record<string,Option>};
export type MediaReport = {kind:MediaKind;summary:string[];warnings:string[];recommended:string[];links?:{label:string;href:string}[]};
type Action = {id:string;label:string;description:string;option?:{key:string;label:string;placeholder?:string}};
export const MEDIA_ACTIONS:Record<MediaKind,Action[]> = {
  image:[
    {id:"image-resize",label:"Downsize",description:"Fit inside a maximum size without stretching or enlarging.",option:{key:"maxWidth",label:"Maximum long side (px)",placeholder:"1600"}},
    {id:"image-webp",label:"Convert to WebP",description:"Export a WebP copy, preserving transparency.",option:{key:"quality",label:"Quality (0–100)",placeholder:"85"}},
    {id:"image-strip-metadata",label:"Strip image metadata",description:"Export from visible pixels, excluding original EXIF, GPS and XMP. Exports PNG unless WebP is selected."},
  ],
  pdf:[
    {id:"pdf-compress",label:"Compress PDF",description:"Lossless repack; keeps text, links and forms. Keeps the original bytes if no smaller verified copy is available."},
    {id:"pdf-strip-metadata",label:"Strip document metadata",description:"Remove the PDF Info dictionary and document-level XMP only. This does not redact contents or remove attachments."},
    {id:"pdf-remove-blank",label:"Remove verified blank pages",description:"Requires confirmation. Pages with marks, scans, annotations or uncertain content are never treated as blank."},
  ],
};

const pageLimit = 80;
const name = PDFName.of;
const pdfOptions = {throwOnInvalidObject:true, updateMetadata:false};
const saveOptions = {useObjectStreams:true,updateFieldAppearances:false,addDefaultPage:false};

async function classify(file:File):Promise<MediaKind>{
  if(!file.size||file.size>MAX_FILE_BYTES) throw new Error("Choose a nonempty file up to "+fileSize(MAX_FILE_BYTES)+".");
  const format = await detectFile(file);
  if(format === "PDF") return "pdf";
  if(format==="PNG"||format==="JPEG"||format==="WebP") return "image";
  throw new Error("Choose a PDF, JPEG, PNG, or WebP.");
}

async function staticRaster(file:File){
  const info = await inspectRaster(file);
  const data = new DataView(await file.arrayBuffer());
  const png=data.getUint32(0)===0x89504e47;
  const webp=data.getUint32(0)===0x52494646;
  let animated=false;
  if(png||webp){
    for(let i=png?8:12;i+8<=data.byteLength;){
      const bytes=data.getUint32(png?i:i+4,webp);
      const tag=data.getUint32(png?i+4:i);
      const next=i+(png?12:8)+bytes+(webp?bytes%2:0);
      if(next>data.byteLength) throw new Error("The image contains a truncated chunk.");
      if(tag===0x6163544c||tag===0x414e494d||tag===0x414e4d46||(tag===0x56503858&&bytes>0&&(data.getUint8(i+8)&2)!==0)) animated=true;
      i=next;
    }
  }
  return {...info,animated};
}

function integer(value:Option|undefined, fallback:number, min:number, max:number, title:string){
  if(value===undefined||value==="") return fallback;
  const n=typeof value==="number"?value:typeof value==="string"&&/^\d+$/.test(value.trim())?Number(value):NaN;
  if(!Number.isInteger(n)||n<min||n>max) throw new Error(title+" must be a whole number from "+min+" to "+max+".");
  return n;
}

function outputName(file:File, extension:string){
  return (file.name.replace(/\.[^.]+$/, "")||"file")+"-noxtez."+extension;
}

async function runImage(file:File, steps:MediaStep[]){
  const initial=await staticRaster(file);
  if(initial.animated) throw new Error("Animated images are not supported here; the Workbench will not flatten their frames.");
  let bitmap:ImageBitmap;
  try {bitmap=await createImageBitmap(file);} catch {throw new Error("Could not decode this image.");}
  try {
    let {width,height}=bitmap;
    if(width*height>24_000_000||width>12000||height>12000||width<1||height<1) throw new Error("The decoded image exceeds the Workbench limits.");
    let webp=false, quality=.85, stripped=false, resized=false;
    for(const step of steps){
      if(step.id==="image-resize"){
        const maxW=integer(step.options?.maxWidth,1600,1,12000,"Maximum long side");
        const maxH=integer(step.options?.maxHeight,maxW,1,12000,"Maximum height");
        const scale=Math.min(1,maxW/width,maxH/height);
        const w=Math.max(1,Math.round(width*scale)), h=Math.max(1,Math.round(height*scale));
        resized ||= w!==width||h!==height;
        width=w; height=h;
      } else if(step.id==="image-webp"){
        webp=true; quality=integer(step.options?.quality,85,0,100,"Quality")/100;
      } else if(step.id==="image-strip-metadata") stripped=true;
    }
    // The source is decoded once, and exported once. Intermediate stages never
    // re-encode JPEG or WebP. Resize-only output is a lossless PNG.
    if(!resized&&!webp&&!stripped) return {blob:file,name:file.name,summary:["Already within the requested dimensions; original unchanged."]};
    const mime=webp?"image/webp":"image/png";
    let blob:Blob|null;
    if(typeof OffscreenCanvas!=="undefined"){
      const canvas=new OffscreenCanvas(width,height);
      const ctx=canvas.getContext("2d");
      if(!ctx) throw new Error("Image processing requires browser canvas support.");
      ctx.imageSmoothingQuality="high";
      ctx.drawImage(bitmap,0,0,width,height);
      blob=await canvas.convertToBlob({type:mime,quality});
    } else {
      const canvas=document.createElement("canvas");
      canvas.width=width;canvas.height=height;
      const ctx=canvas.getContext("2d");
      if(!ctx) throw new Error("Image processing requires browser canvas support.");
      ctx.imageSmoothingQuality="high";
      ctx.drawImage(bitmap,0,0,width,height);
      blob=await new Promise(resolve=>canvas.toBlob(resolve,mime,quality));
    }
    if(!blob||blob.type!==mime) throw new Error("This browser cannot create the selected image format.");
    return {blob,name:outputName(file,webp?"webp":"png"),summary:[
      width+" × "+height+" px · "+fileSize(file.size)+" → "+fileSize(blob.size),
      "Exported from visible pixels; original EXIF, GPS and XMP are not copied.",
    ]};
  } finally {bitmap.close();}
}

function protectedObjects(doc:PDFDocument){
  const seen=new Set<PDFObject>();
  const objects=doc.context.enumerateIndirectObjects().map(([,o])=>o);
  while(objects.length){
    const obj=objects.pop()!;
    if(seen.has(obj)) continue; seen.add(obj);
    if(obj instanceof PDFRawStream) objects.push(obj.dict);
    if(obj instanceof PDFArray) for(let i=0;i<obj.size();i++) objects.push(obj.get(i));
    if(obj instanceof PDFDict){
      if(obj.has(name("ByteRange"))||obj.has(name("Perms"))||obj.has(name("Linearized"))||obj.has(name("XFA"))||
         obj.get(name("Type"))===name("Sig")||obj.get(name("FT"))===name("Sig")) return true;
      for(const [ ,value] of obj.entries()) objects.push(value);
    }
  }
  return false;
}

async function loadPdf(bytes:Uint8Array){
  const doc=await PDFDocument.load(bytes,pdfOptions);
  if(doc.getPageCount()<1||doc.getPageCount()>pageLimit) throw new Error("Use a PDF with 1–"+pageLimit+" pages for this Workbench.");
  const raw=new TextDecoder("latin1").decode(bytes);
  const guarded=!/^%PDF-1\.[0-7](?:\r|\n)/.test(raw) || !/%%EOF\s*$/.test(raw) ||
    /\/(?:Prev|XRefStm)(?=[\s()[\]<>/%]|$)/.test(raw) || (raw.match(/(?:^|[\r\n])%%EOF(?=\s|$)/g)??[]).length!==1 || protectedObjects(doc);
  return {doc,guarded};
}

async function withPdfJs<T>(bytes:Uint8Array, fn:(pdf:import("pdfjs-dist").PDFDocumentProxy,ops:typeof import("pdfjs-dist").OPS)=>Promise<T>){
  const engine=await import("pdfjs-dist");
  engine.GlobalWorkerOptions.workerSrc=new URL("pdfjs-dist/build/pdf.worker.min.mjs",import.meta.url).toString();
  const task=engine.getDocument({data:bytes.slice(),useWasm:false,useSystemFonts:true,maxImageSize:24_000_000,stopAtErrors:true});
  try { return await fn(await task.promise,engine.OPS); }
  finally {await task.destroy();}
}

function blankCandidates(doc:PDFDocument){
  const catalogKeys=["Outlines","Names","Dests","StructTreeRoot","PageLabels","AcroForm","OpenAction","AA","Threads","Collection"];
  if(catalogKeys.some(key=>doc.catalog.has(name(key)))) return [];
  const pages=doc.getPages();
  // Destinations could live in an annotation on a different page. An explicit
  // empty annotation array has no links or form widgets to protect.
  if(pages.some(({node})=>{
    if(["AA","B","StructParents"].some(key=>node.has(name(key)))) return true;
    if(!node.has(name("Annots"))) return false;
    const annotations=doc.context.lookup(node.get(name("Annots")));
    return !(annotations instanceof PDFArray) || annotations.size()!==0;
  })) return [];
  return pages.flatMap(({node},i)=>{
    // An absent stream or empty stream array is the only structural candidate.
    // A white visual preview alone is insufficient; even an all-white scan is content.
    const stream=node.get(name("Contents"));
    if(!stream) return [i];
    const resolved=doc.context.lookup(stream);
    return resolved instanceof PDFArray && resolved.size()===0?[i]:[];
  });
}

const maxAuditPages=20;
const pageList=(numbers:number[])=>numbers.map(n=>n+1).join(", ");

async function pageAudit(bytes:Uint8Array,candidates:number[],scan:boolean){
  if(typeof document==="undefined") return {blank:[],scans:[],textPages:0,checked:0};
  return withPdfJs(bytes,async(pdf,ops)=>{
    const blank:number[]=[],scans:number[]=[];
    let textPages=0,checked=0;
    const imageOps:number[]=[ops.paintImageXObject,ops.paintImageXObjectRepeat,ops.paintInlineImageXObject,ops.paintInlineImageXObjectGroup].filter((op):op is number=>typeof op==="number");
    const indexes=new Set([...(scan?Array.from({length:Math.min(pdf.numPages,maxAuditPages)},(_,i)=>i):[]),...candidates]);
    for(const i of indexes){
      const page=await pdf.getPage(i+1);
      try {
        if(scan&&i<maxAuditPages){
          const content=await page.getTextContent();
          checked++;
          if(content.items.some(item=>"str" in item&&item.str.trim())) textPages++;
          else if((await page.getOperatorList()).fnArray.some(op=>imageOps.includes(op))) scans.push(i);
        }
        if(candidates.includes(i)&&!(await page.getAnnotations()).length){
          const v=page.getViewport({scale:1});
          if(!Number.isFinite(v.width)||!Number.isFinite(v.height)||Math.min(v.width,v.height)<=0) continue;
          const viewport=page.getViewport({scale:96/Math.max(v.width,v.height)});
          const canvas=document.createElement("canvas");
          canvas.width=Math.max(1,Math.ceil(viewport.width)); canvas.height=Math.max(1,Math.ceil(viewport.height));
          const ctx=canvas.getContext("2d",{willReadFrequently:true});
          if(!ctx) continue;
          await page.render({canvas,canvasContext:ctx,viewport,background:"#fff"}).promise;
          if(ctx.getImageData(0,0,canvas.width,canvas.height).data.every(value=>value===255)) blank.push(i);
        }
      } finally {page.cleanup();}
    }
    return {blank,scans,textPages,checked};
  });
}

function refUseCount(doc:PDFDocument,ref:PDFRef){
  const objects=[...doc.context.enumerateIndirectObjects().map(([,obj])=>obj),...Object.values(doc.context.trailerInfo).filter((o):o is PDFObject=>o!==undefined)];
  // Walk without dereferencing; we only need to count explicit references.
  const seen=new Set<PDFObject>();
  let count=0;
  while(objects.length){
    const obj=objects.pop()!;
    if(obj instanceof PDFRef){if(obj.tag===ref.tag) count++;continue;}
    if(seen.has(obj)) continue; seen.add(obj);
    if(obj instanceof PDFRawStream) objects.push(obj.dict);
    if(obj instanceof PDFArray) for(let i=0;i<obj.size();i++) objects.push(obj.get(i));
    if(obj instanceof PDFDict) for(const [,value] of obj.entries()) objects.push(value);
  }
  return count;
}

function stripDocumentMetadata(doc:PDFDocument){
  const info=doc.context.trailerInfo.Info, xmp=doc.catalog.get(name("Metadata"));
  const targets=[info,xmp];
  // Refuse shared streams/objects rather than dropping bytes still needed by
  // another part of the document or pretending a remaining copy was erased.
  if(targets.some(target=>target instanceof PDFRef && refUseCount(doc,target)!==1))
    throw new Error("Document metadata shares references with other objects, so it was not removed.");
  const infoObj=doc.context.lookup(info), xmpObj=doc.context.lookup(xmp);
  if (infoObj instanceof PDFDict && infoObj.entries().some(([,value])=>!(value instanceof PDFHexString)&&!(value instanceof PDFString)&&!(value instanceof PDFName)&&!(value instanceof PDFNumber)&&!(value instanceof PDFBool))) throw new Error("The PDF Info dictionary contains structured attributes that could not be safely removed.");
  if(info&&!(infoObj instanceof PDFDict)) throw new Error("The PDF Info dictionary could not be verified.");
  if(xmp&&!(xmpObj instanceof PDFRawStream)) throw new Error("The document-level XMP stream could not be verified.");
  if(info){delete doc.context.trailerInfo.Info;if(info instanceof PDFRef)doc.context.delete(info);}
  if(xmp){doc.catalog.delete(name("Metadata"));if(xmp instanceof PDFRef)doc.context.delete(xmp);}
  return Boolean(info||xmp);
}

export async function inspectMedia(file:File):Promise<MediaReport>{
  const kind=await classify(file);
  if(kind==="image"){
    const image=await staticRaster(file);
    return {kind,summary:[image.format+" · "+image.width+" × "+image.height+" px · "+fileSize(file.size)],
      warnings:image.animated?["Animated image; not editable in this Workbench."]:[],
      recommended:image.animated?[]:["image-resize","image-webp","image-strip-metadata"]};
  }
  const bytes=new Uint8Array(await file.arrayBuffer());
  const summary=["PDF · "+fileSize(file.size)];
  const warnings:string[]=[];
  const links=[{label:"Make PDF Searchable (English OCR)",href:"/tools/pdf-ocr"},{label:"Review or select pages in PDF Organizer",href:"/tools/pdf-studio"}];
  let loaded:Awaited<ReturnType<typeof loadPdf>>;
  try {loaded=await loadPdf(bytes);}
  catch {return {kind,summary,warnings:["This PDF could not be safely inspected. It may be encrypted, malformed, or outside the page limit."],recommended:[]};}
  const {doc,guarded}=loaded;
  summary.push(doc.getPageCount()+" page(s)");
  if(guarded) return {kind,summary,warnings:["Signed, protected, or structurally ambiguous PDF. Workbench changes are disabled."],recommended:[]};
  const recommended=["pdf-compress","pdf-strip-metadata"];
  try {
    const audit=await pageAudit(bytes,blankCandidates(doc),true);
    if(audit.checked) summary.push("Selectable text on "+audit.textPages+" of "+audit.checked+" page(s) checked.");
    if(audit.scans.length) warnings.push("Image-only, possibly scanned page(s): "+pageList(audit.scans)+". These are not blank pages.");
    if(audit.blank.length){
      summary.push("Verified blank page(s): "+pageList(audit.blank)+".");
      if(audit.blank.length<doc.getPageCount()) recommended.push("pdf-remove-blank");
    }
  } catch {warnings.push("Page-content inspection was unavailable. No pages were marked blank.");}
  return {kind,summary,warnings,recommended,links};
}

export async function runMedia(file:File,steps:MediaStep[]):Promise<{blob:Blob;name:string;summary:string[]}>{
  const kind=await classify(file);
  if(!steps.length||steps.length>20) throw new Error("Choose 1 to 20 Workbench actions.");
  if(steps.some(step=>!MEDIA_ACTIONS[kind].some(action=>action.id===step.id))) throw new Error("This action does not support the selected file.");
  if(kind==="image") return runImage(file,steps);
  let bytes:Uint8Array=new Uint8Array(await file.arrayBuffer());
  // Reject even before an otherwise harmless no-op: the pipeline never silently
  // changes a signed, encrypted, or parser-ambiguous PDF.
  const initial=await loadPdf(bytes).catch(()=>{throw new Error("This PDF cannot be changed safely. It may be encrypted, malformed, or outside the page limit.");});
  if(initial.guarded) throw new Error("Signed, protected, or structurally ambiguous PDFs cannot be changed here.");
  const summary:string[]=[];
  let changed=false;
  for(const step of steps){
    if(step.id==="pdf-compress"){
      const result=await repackPdf(bytes);
      if(result.status==="unsupported"||result.status==="not-verified") throw new Error("The lossless compression result could not be verified. The original is unchanged.");
      if(result.status==="compressed"){
        summary.push("Lossless compression: "+fileSize(bytes.length)+" → "+fileSize(result.bytes.length)+".");
        bytes=result.bytes;changed=true;
      } else summary.push("Lossless compression: no smaller copy available.");
      continue;
    }
    const {doc,guarded}=await loadPdf(bytes);
    if(guarded) throw new Error("The PDF could not be changed safely.");
    if(step.id==="pdf-strip-metadata"){
      if(!stripDocumentMetadata(doc)){summary.push("No PDF Info dictionary or document-level XMP to remove.");continue;}
      summary.push("Removed PDF Info and/or document-level XMP. Page text, other metadata and attachments were not sanitized.");
    } else {
      if(step.options?.confirmed!==true) throw new Error("Confirm removal of verified blank pages before running this action.");
      const candidates=blankCandidates(doc);
      if(!candidates.length){summary.push("No pages met the safe blank-page criteria.");continue;}
      const {blank}=await pageAudit(bytes,candidates,false).catch(()=>{throw new Error("Blank pages could not be verified by the browser. No pages were removed.");});
      if(!blank.length){summary.push("No pages verified blank. The original pages were kept.");continue;}
      if(blank.length===doc.getPageCount()) throw new Error("The PDF must retain at least one page.");
      for(const i of blank.slice().reverse()) doc.removePage(i);
      summary.push("Removed verified blank page(s): "+pageList(blank)+".");
    }
    const candidate=await doc.save(saveOptions);
    const reopened=await loadPdf(candidate);
    if(reopened.guarded||reopened.doc.getPageCount()!==doc.getPageCount()||
      step.id==="pdf-strip-metadata"&&(reopened.doc.context.trailerInfo.Info||reopened.doc.catalog.has(name("Metadata"))))
      throw new Error("The PDF output could not be verified.");
    bytes=candidate;changed=true;
  }
  return {blob:changed?new Blob([new Uint8Array(bytes)],{type:"application/pdf"}):file,name:changed?outputName(file,"pdf"):file.name,summary};
}
