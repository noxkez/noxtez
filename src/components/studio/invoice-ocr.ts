import {inspectRaster} from "@/engine/raster";
import {detectFile} from "@/lib/files";
import type {Worker} from "tesseract.js";

export async function scanInvoices(files:File[],signal:AbortSignal,progress:(value:string)=>void,take:(name:string,text:string,error?:string)=>void){
  const maxSide=2200;
  if(!files.length||files.length>3||files.some(file=>file.size===0||file.size>8_000_000))throw Error("Choose 1–3 nonempty invoices, at most 8 MB per file.");
  let worker:Worker|undefined;
  let opening:Promise<Worker>|undefined;
  const stop=()=>{if(worker){const current=worker;worker=undefined;void current.terminate().catch(()=>{});}};
  signal.addEventListener("abort",stop,{once:true});
  async function ocr(canvas:HTMLCanvasElement){
    try{
      signal.throwIfAborted();
      if(!opening)opening=(async()=>{
        const {createWorker,OEM}=await import("tesseract.js");
        signal.throwIfAborted();
        const root=location.origin+"/engines";
        const instance=await createWorker("eng",OEM.LSTM_ONLY,{workerPath:root+"/worker.min.js",corePath:root+"/tesseract-core-lstm.wasm.js",langPath:root,workerBlobURL:false,cacheMethod:"none",gzip:true});
        if(signal.aborted){await instance.terminate();signal.throwIfAborted();}
        return worker=instance;
      })();
      const instance=await opening;
      signal.throwIfAborted();
      return await new Promise<string>((resolve,reject)=>{
        const abort=()=>reject(signal.reason);
        signal.addEventListener("abort",abort,{once:true});
        void instance.recognize(canvas).then(result=>resolve(result.data.text),reject).finally(()=>signal.removeEventListener("abort",abort));
      });
    }finally{canvas.width=0;}
  }
  try{
    for(const file of files){
      signal.throwIfAborted();
      progress("Reading "+file.name+" locally…");
      try{
        const format=await detectFile(file);
        let text="";
        if(format==="PDF"){
          const engine=await import("pdfjs-dist");
          engine.GlobalWorkerOptions.workerSrc=new URL("pdfjs-dist/build/pdf.worker.min.mjs",import.meta.url).toString();
          const task=engine.getDocument({data:new Uint8Array(await file.arrayBuffer()),useWasm:false,useSystemFonts:true,maxImageSize:25_000_000});
          const cancel=()=>void task.destroy().catch(()=>{});
          signal.addEventListener("abort",cancel,{once:true});
          try{
            const pdf=await task.promise;
            if(pdf.numPages>3)throw Error("Use an invoice PDF with no more than 3 pages.");
            for(let index=1;index<=pdf.numPages;index++){
              signal.throwIfAborted();
              progress("Reading "+file.name+" · page "+index+" of "+pdf.numPages);
              const page=await pdf.getPage(index);
              const items=await page.getTextContent();
              let pageText=items.items.map(item=>"str" in item?item.str+(item.hasEOL?"\n":" "):"").join("");
              if(!pageText.trim()){
                const base=page.getViewport({scale:1});
                const viewport=page.getViewport({scale:Math.min(5,maxSide/Math.max(base.width,base.height))});
                const canvas=document.createElement("canvas");
                canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
                try{await page.render({canvas,viewport}).promise;pageText=await ocr(canvas);}finally{canvas.width=0;}
              }
              text+=(text?"\n":"")+pageText.slice(0,20_000);
              page.cleanup();
            }
          }finally{signal.removeEventListener("abort",cancel);await task.destroy().catch(()=>{});}
        }else if(format==="PNG"||format==="JPEG"){
          await inspectRaster(file);
          const bitmap=await createImageBitmap(file);
          try{
            const scale=Math.min(1,maxSide/Math.max(bitmap.width,bitmap.height));
            const canvas=document.createElement("canvas");
            canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
            const context=canvas.getContext("2d");
            if(!context)throw Error("Image rendering is unavailable in this browser.");
            context.fillStyle="#fff";context.fillRect(0,0,canvas.width,canvas.height);
            context.drawImage(bitmap,0,0,canvas.width,canvas.height);
            text=(await ocr(canvas)).slice(0,20_000);
          }finally{bitmap.close();}
        }else throw Error("Choose a PDF, JPEG or PNG invoice.");
        signal.throwIfAborted();
        if(!text.trim())throw Error("No invoice text found. Try a clearer English scan.");
        take(file.name,text);
      }catch(error){if(signal.aborted)throw error;take(file.name,"",error instanceof Error?error.message:"Could not read this invoice.");}
    }
  }finally{stop();signal.removeEventListener("abort",stop);}
}
