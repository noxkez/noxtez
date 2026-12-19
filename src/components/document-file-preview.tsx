"use client";
import {useEffect,useState} from "react";
import type {FileInspection} from "@/lib/files";

const texts=new Set(["CSV","JSON","TEXT","HTML"]);
export const documentPreviewBytes=8*1024;
const pdfPreviewBytes=8*1024*1024;
type Result={file:File; text:string; truncated:boolean}|{file:File; image:string}|{file:File; error:string};

export async function readDocumentSnippet(file:Blob) {
  const truncated=file.size>documentPreviewBytes;
  const bytes=await file.slice(0,documentPreviewBytes).arrayBuffer();
  // Do not show a false U+FFFD if the preview ends partway through one UTF-8 character.
  return {text:new TextDecoder("utf-8",{fatal:true}).decode(bytes,{stream:truncated}),truncated};
}

export function DocumentFilePreview({file,inspected}:{file:File;inspected:FileInspection}){
  const [result,setResult]=useState<Result>();
  const format=inspected.format;
  const supported=Boolean(format&&!inspected.issue&&file.size&&(format==="PDF"||texts.has(format)));
  const pdf=format==="PDF";
  const current=result?.file===file?result:undefined;

  useEffect(()=>{
    if(!supported)return;
    let active=true;
    let task:import("pdfjs-dist").PDFDocumentLoadingTask|undefined;
    let rendering:import("pdfjs-dist").RenderTask|undefined;
    const cancel=()=>{
      active=false;
      rendering?.cancel();
      void task?.destroy().catch(()=>{});
      task=undefined;
    };
    // Only one PDF page is rendered, and a stalled preview must not hold a worker indefinitely.
    const deadline=pdf?window.setTimeout(()=>{
      cancel();
      setResult({file,error:"First-page preview took too long. You can still open this file in a PDF tool."});
    },15_000):undefined;
    void (async()=>{
      if(!pdf){
        const piece=await readDocumentSnippet(file);
        if(active)setResult({file,...piece});
        return;
      }
      if(file.size>pdfPreviewBytes)throw Error("First-page preview is available for PDFs up to 8 MiB. You can still open compatible files in a PDF tool.");
      const engine=await import("pdfjs-dist");
      if(!active)return;
      engine.GlobalWorkerOptions.workerSrc=new URL("pdfjs-dist/build/pdf.worker.min.mjs",import.meta.url).toString();
      const data=new Uint8Array(await file.arrayBuffer());
      if(!active)return;
      task=engine.getDocument({data,useWasm:false,useSystemFonts:true,maxImageSize:4_000_000});
      const doc=await task.promise;
      if(!active)return;
      const page=await doc.getPage(1);
      if(!active)return;
      const unit=page.getViewport({scale:1});
      const edge=Math.max(unit.width,unit.height);
      if(!Number.isFinite(edge)||edge<=0)throw Error("Could not read the page dimensions.");
      const viewport=page.getViewport({scale:420/edge});
      const canvas=document.createElement("canvas");
      canvas.width=Math.max(1,Math.ceil(viewport.width));
      canvas.height=Math.max(1,Math.ceil(viewport.height));
      rendering=page.render({canvas,viewport,annotationMode:engine.AnnotationMode.DISABLE});
      await rendering.promise;
      if(active)setResult({file,image:canvas.toDataURL("image/png")});
    })().catch((error:unknown)=>{
      if(!active)return;
      const message=error instanceof Error?error.message:"";
      setResult({file,error:message.startsWith("First-page preview")?message:
        pdf?"Unable to preview this PDF. It may be password-protected or use an unsupported feature.":"This file could not be previewed as UTF-8 text."});
    }).finally(()=>{
      if(deadline!==undefined)window.clearTimeout(deadline);
      const previous=task;task=undefined;
      void previous?.destroy().catch(()=>{});
    });
    return ()=>{
      if(deadline!==undefined)window.clearTimeout(deadline);
      cancel();
    };
  },[file,pdf,supported]);

  if(!supported)return null;
  const title=pdf?"PDF first page":format==="HTML"?"HTML source preview":inspected.delimiter==="\t"?"TSV preview":format==="TEXT"?"Text preview":format+" preview";
  return <section aria-label={title} data-testid="document-file-preview" style={{minWidth:0,width:"100%"}}>
    {!current&&<p role="status">Preparing preview…</p>}
    {current&&"error" in current&&<p role="status">{current.error}</p>}
    {current&&"text" in current&&<>
      <pre aria-label={title} style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",overflow:"auto",maxHeight:"15rem",margin:"8px 0"}}>{current.text}</pre>
      {current.truncated&&<p>Preview shows only the first 8 KiB. The original file is unchanged.</p>}
    </>}
    {current&&"image" in current&&<img src={current.image} alt="First page of the selected PDF" style={{display:"block",maxWidth:"100%",maxHeight:"18rem",objectFit:"contain",marginTop:8}}/>}
  </section>;
}
