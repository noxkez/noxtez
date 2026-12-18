"use client";
import {useEffect,useRef,useState,type PointerEvent} from "react";
import type {PDFDocumentProxy} from "pdfjs-dist";
import {save,Range,Color,errorText,type EditorProps} from "./common";

import {colorDraft,numberDraft,readEditDraft,textDraft,writeEditDraft} from "./edit-draft";

async function render(pdf:PDFDocumentProxy,index:number,max:number){
 const page=await pdf.getPage(index+1),size=page.getViewport({scale:1});
 const viewport=page.getViewport({scale:max/Math.max(size.width,size.height)});
 const canvas=document.createElement("canvas");canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
 await page.render({canvas,viewport}).promise;
 return canvas;
}
function jpeg(c:HTMLCanvasElement,quality:number){
 return new Promise<Uint8Array>((resolve,reject)=>c.toBlob(blob=>{if(!blob)return reject(Error("Unable to encode this page."));void blob.arrayBuffer().then(b=>resolve(new Uint8Array(b)),reject);},"image/jpeg",quality));
}
type Mark={p:number;x:number;y:number;size:number;color:string;kind:string;text:string;image?:string};
type PageOrder={p:number;r:number};
function pageIndex(value:unknown,pages:number):value is number{
  return typeof value==="number"&&Number.isInteger(value)&&value>=0&&value<pages;
}
function restoreOrder(value:unknown,pages:number):PageOrder[]{
  const initial=Array.from({length:pages},(_,p)=>({p,r:0}));
  if(!Array.isArray(value)||!value.length||value.length>80)return initial;
  return value.every(m=>m&&pageIndex(m.p,pages)&&[0,90,180,270].includes(m.r))
    ?value.map(m=>({p:m.p,r:m.r})):initial;
}
function drawMark(ctx:CanvasRenderingContext2D,m:Mark){
 const {width:w,height:h}=ctx.canvas;
 const x=w*m.x/100,y=h*m.y/100,size=w*m.size/100;
 ctx.save();ctx.fillStyle=m.color;
 if(m.kind==="Highlight"){ctx.globalAlpha=.4;ctx.fillRect(x,y,size*4,size);}
 else{ctx.font="bold "+size+"px sans-serif";ctx.textBaseline="top";ctx.fillText(m.kind==="Check"?"✓":m.text,x,y,w-x);}
 ctx.restore();
}
export default function Pdf({id,files,editDraftId}:EditorProps){
 const [saved]=useState(()=>readEditDraft(editDraftId));
 const [pdf,setPdf]=useState<PDFDocumentProxy>(),[err,error]=useState(""),[busy,setBusy]=useState("Opening pages…");
 const [page,go]=useState(0),[zoom,magnify]=useState(()=>numberDraft(saved.zoom,50,250,100)),[quality,setQuality]=useState(()=>numberDraft(saved.quality,15,95,70));
 const [thumbs,setThumbs]=useState<string[]>([]),[order,setOrder]=useState<PageOrder[]>([]);
 const [marks,setMarks]=useState<Mark[]>([]),[kind,change]=useState(id==="pdf-sign"?"Signature":typeof saved.kind==="string"&&["Text","Highlight","Check"].includes(saved.kind)?saved.kind:"Text"),[text,caption]=useState(()=>textDraft(saved.text,"Approved")),[color,tint]=useState(()=>colorDraft(saved.color,"#5935b8")),[size,setSize]=useState(()=>numberDraft(saved.size,1,12,5));
 const [out,output]=useState(""),[result,setResult]=useState("");
 const [flatten,setFlatten]=useState(false);
 const ref=useRef<HTMLCanvasElement>(null),ink=useRef<HTMLCanvasElement>(null),signed=useRef(false);
 const editing=id==="pdf-sign"||id==="pdf-editor",organizer=id==="pdf-studio",images=id==="pdf-to-images",extract=id==="pdf-to-text",reader=id==="pdf-reader",gray=id==="pdf-grayscale",compress=id==="pdf-compress";
 useEffect(()=>{
   let closed=false,doc:PDFDocumentProxy|undefined;
   setFlatten(false);setResult("");
   let task:import('pdfjs-dist').PDFDocumentLoadingTask|undefined;
   void (async()=>{
    const engine=await import("pdfjs-dist");
    engine.GlobalWorkerOptions.workerSrc=new URL("pdfjs-dist/build/pdf.worker.min.mjs",import.meta.url).toString();
    task=engine.getDocument({data:new Uint8Array(await files[0].arrayBuffer()),useWasm:false,useSystemFonts:true});
    doc=await task.promise;
    if(closed){await task.destroy();return;}
    if(doc.numPages>80)throw Error("Choose up to 80 pages.");
    setOrder(restoreOrder(saved.order,doc.numPages));
    if(pageIndex(saved.page,doc.numPages))go(saved.page);
    setPdf(doc);
    if(organizer||extract){
      let combined="";
      for(let i=0;i<doc.numPages&&!closed;i++){
        setBusy("Reading page "+(i+1)+" of "+doc.numPages);
        if(organizer){const thumb=(await render(doc,i,210)).toDataURL("image/jpeg",.68);setThumbs(old=>[...old,thumb]);}
        else{const p=await doc.getPage(i+1);const content=await p.getTextContent();combined+=content.items.map(t=>"str" in t?t.str+(t.hasEOL?"\n":" "):"").join("")+"\n\n";}
      }
      output(combined.trim());
    }
   })().catch(e=>{if(!closed)error(errorText(e));}).finally(()=>{if(!closed)setBusy("");});
   return ()=>{closed=true;void task?.destroy();};
 },[files,organizer,extract,id,saved]);
 useEffect(()=>{
   if(!pdf)return;
   writeEditDraft(editDraftId,{page,zoom,quality,order,kind,text,color,size});
 },[editDraftId,pdf,page,zoom,quality,order,kind,text,color,size]);
 useEffect(()=>{
   if(!pdf||!ref.current)return;
   let closed=false;
   void (async()=>{
    const canvas=await render(pdf,page,1200);
    if(closed||!ref.current)return;
    const view=ref.current;view.width=canvas.width;view.height=canvas.height;
    const ctx=view.getContext("2d")!;
    if(gray)ctx.filter="grayscale(100%)";ctx.drawImage(canvas,0,0);ctx.filter="none";
    for(const m of marks.filter(m=>m.p===page)){
      if(m.image){const img=new Image();img.src=m.image;await img.decode();if(closed)return;ctx.drawImage(img,view.width*m.x/100,view.height*m.y/100,view.width*m.size/100,view.width*m.size/300);}
      else drawMark(ctx,m);
    }
   })().catch(e=>{if(!closed)error(errorText(e));});
   return ()=>{closed=true;};
 },[pdf,page,marks,gray]);
 function pen(e:PointerEvent<HTMLCanvasElement>){
   const node=e.currentTarget,r=node.getBoundingClientRect(),ctx=node.getContext("2d")!;
   const x=(e.clientX-r.left)*node.width/r.width,y=(e.clientY-r.top)*node.height/r.height;
   if(e.type==="pointerdown"){node.setPointerCapture(e.pointerId);ctx.beginPath();ctx.moveTo(x,y);}
   else if(node.hasPointerCapture(e.pointerId)){ctx.lineWidth=4;ctx.lineCap="round";ctx.lineTo(x,y);ctx.stroke();signed.current=true;}
 }
 async function download(){
   if(!pdf)return;
   error("");setResult("");setBusy("Preparing file…");
   try{
    if(extract){save("document.txt",out);return;}
    if(compress&&!flatten){
      const {repackPdf}=await import("@/engine/pdf-compress");
      const packed=await repackPdf(new Uint8Array(await files[0].arrayBuffer()));
      if(packed.status==="compressed"){
        setResult("Kept text, links and forms. Saved "+(files[0].size-packed.bytes.length).toLocaleString()+" bytes · "+
          files[0].size.toLocaleString()+" → "+packed.bytes.length.toLocaleString()+" bytes.");
        save("pdf-compress.pdf",new Blob([new Uint8Array(packed.bytes)],{type:"application/pdf"}));
      }else if(packed.status==="not-smaller")setResult("No smaller copy was found without losing features. The original is unchanged; no file was saved.");
      else setResult("Couldn’t verify a smaller copy that keeps this PDF’s features. The original is unchanged; no file was saved.");
      return;
    }
    const {PDFDocument,degrees}=await import("pdf-lib");
    const target=await PDFDocument.create();
    if(organizer||editing){
      const original=await PDFDocument.load(await files[0].arrayBuffer());
      if(organizer){
       for(const {p,r} of order){
         const [copy]=await target.copyPages(original,[p]);copy.setRotation(degrees((copy.getRotation().angle+r)%360));target.addPage(copy);
       }
      }else{
       for(const mark of marks){
        const sheet=original.getPage(mark.p),box=sheet.getCropBox();
        const angle=(sheet.getRotation().angle%360+360)%360;
        const w=angle%180?box.height:box.width,h=angle%180?box.width:box.height;
        const overlay=document.createElement("canvas");overlay.width=1800;overlay.height=Math.min(4800,Math.ceil(1800*h/w));
        if(mark.image){
         const img=new Image();img.src=mark.image;await img.decode();
         overlay.getContext("2d")!.drawImage(img,overlay.width*mark.x/100,overlay.height*mark.y/100,overlay.width*mark.size/100,overlay.width*mark.size/300);
        }else drawMark(overlay.getContext("2d")!,mark);
        const stamp=await original.embedPng(overlay.toDataURL());
        sheet.drawImage(stamp,{x:box.x+([90,180].includes(angle)?box.width:0),y:box.y+([180,270].includes(angle)?box.height:0),width:w,height:h,rotate:degrees(angle)});
       }
       save(id+".pdf",new Blob([new Uint8Array(await original.save())],{type:"application/pdf"}));return;
      }
    }else{
     const pages:Record<string,Uint8Array>={};let bytes=0;
     for(let p=0;p<pdf.numPages;p++){
       setBusy("Converting page "+(p+1)+" of "+pdf.numPages);
       const screen=await render(pdf,p,images?1800:compress?Math.round(600+quality*12):1400);
       if(gray){const ctx=screen.getContext("2d")!;ctx.filter="grayscale(100%)";ctx.drawImage(screen,0,0);}
       const data=await jpeg(screen,quality/100);
       bytes+=data.length;if(bytes>75_000_000)throw Error("Use a smaller document or lower quality.");
       if(images){pages["page-"+(p+1)+".jpg"]=data;continue;}
       const {width,height}=(await pdf.getPage(p+1)).getViewport({scale:1});
       const img=await target.embedJpg(data);target.addPage([width,height]).drawImage(img,{x:0,y:0,width,height});
     }
     if(images){
       const {zipSync}=await import("fflate");
       save("pages.zip",new Blob([new Uint8Array(zipSync(pages,{level:0}))],{type:"application/zip"}));return;
     }
    }
    const bytes=new Uint8Array(await target.save());
    if(compress&&bytes.length>=files[0].size){setResult("The flattened copy was not smaller. Try a lower quality. No file was saved.");return;}
    setResult("Saved "+Math.ceil(bytes.length/1024)+" KB · Original "+Math.ceil(files[0].size/1024)+" KB");
    save(compress?"pdf-compress-flattened.pdf":id+".pdf",new Blob([bytes],{type:"application/pdf"}));
   }catch(e){error(errorText(e));}finally{setBusy("");}
 }
 function shift(i:number,step:number){const next=[...order];const [m]=next.splice(i,1);next.splice(i+step,0,m);setOrder(next);}
 return <div className="studio-stack">
 {pdf&&organizer&&<div className="page-thumbs">{order.map(({p,r},i)=><div className="studio-stack" key={i}>
   <div>{thumbs[p]&&<img src={thumbs[p]} alt={"Original page "+(p+1)} style={{transform:"rotate("+r+"deg)"}}/>}</div>
   <b>Page {p+1}</b><div className="visual-row">
   <button disabled={!i} onClick={()=>shift(i,-1)}>Earlier</button><button disabled={i===order.length-1} onClick={()=>shift(i,1)}>Later</button>
   <button onClick={()=>setOrder(order.map((x,j)=>j===i?{p,r:(r+90)%360}:x))}>Rotate</button>
   <button disabled={order.length>=80} onClick={()=>setOrder([...order.slice(0,i),{p,r},...order.slice(i)])}>Copy</button>
   <button disabled={order.length===1} onClick={()=>setOrder(order.filter((_,j)=>i!==j))}>Remove</button></div>
 </div>)}</div>}
 {pdf&&extract&&<label className="field">Extracted text<textarea value={out} onChange={e=>output(e.target.value)} rows={12} placeholder="No selectable text found. Scanned pages require OCR."/></label>}
 {pdf&&!extract&&!organizer&&<div className="studio-grid">
   <div className="page-frame"><canvas ref={ref} aria-label="PDF page preview" style={{width:zoom+"%",cursor:editing?"crosshair":"default"}} onClick={e=>{
     if(!editing)return;
     if(kind==="Signature"&&!signed.current){error("Draw your signature before placing it.");return;}
     if(marks.length>=20){error("Up to 20 marks per copy.");return;}
     error("");const box=e.currentTarget.getBoundingClientRect();
     const scale=kind==="Signature"?size*5:size;
     const x=Math.min(100-scale,(e.clientX-box.left)/box.width*100);
     const y=Math.max(0,Math.min(100-scale*(kind==="Signature"?1/3:1)*box.width/box.height,(e.clientY-box.top)/box.height*100));
     setMarks([...marks,{kind,x,y,text,color,p:page,size:scale,image:kind==="Signature"?ink.current?.toDataURL():undefined}]);
   }}/></div>
   <div className="studio-stack">
    <div className="visual-row"><button className="button button-outline" disabled={!page} onClick={()=>go(page-1)}>Previous</button>
    <span>{page+1} / {pdf.numPages}</span><button className="button button-outline" disabled={page+1===pdf.numPages} onClick={()=>go(page+1)}>Next</button></div>
    <Range name="Zoom" value={zoom} max={250} min={50} unit="%" onChange={magnify}/>
    {reader&&<button className="button button-primary" onClick={()=>window.print()}>Print current page</button>}
    {editing&&<>
      {kind==="Signature"?<><b>Draw your signature</b><canvas ref={ink} className="signature-pad" aria-label="Draw your signature" width={600} height={200} onPointerDown={pen} onPointerMove={pen}/><button className="button button-outline" onClick={()=>{signed.current=false;ink.current?.getContext("2d")!.clearRect(0,0,600,200);}}>Clear signature</button></>:<>
        <div className="visual-row">{["Text","Highlight","Check"].map(k=><button className="button button-outline" key={k} aria-pressed={kind===k} onClick={()=>{change(k);tint(k==="Highlight"?"#ffda25":"#5137ad");}}>{k}</button>)}</div>
        {kind==="Text"&&<label className="field">New text<input value={text} maxLength={120} onChange={e=>caption(e.target.value)}/></label>}<Color name="Ink" value={color} onChange={tint}/>
      </>}
      <Range name="Mark size" min={1} max={12} value={size} onChange={setSize}/>
      <p>Tap the page to place your mark. This adds an overlay. It cannot erase or redact existing content.</p>
      <button disabled={!marks.length} className="button button-outline" onClick={()=>setMarks(marks.slice(0,-1))}>Undo mark ({marks.length})</button>
    </>}
    {compress&&<>
      <p>Keep text, links and forms by default. Already compressed PDFs may not get smaller.</p>
      <label><input type="checkbox" checked={flatten} aria-describedby="pdf-flatten-warning" onChange={event=>{setFlatten(event.target.checked);setResult("");}}/> Flatten pages into images (lossy)</label>
      <p id="pdf-flatten-warning">Flattening removes selectable text, links, interactive fields and digital signatures. It may reduce image quality.</p>
    </>}
    {(images||gray||compress&&flatten)&&<><Range name="JPEG quality" value={quality} min={15} max={95} onChange={setQuality}/>{gray&&<p>Each page becomes an image. Selectable text, links and interactive fields are lost.</p>}</>}
   </div>
 </div>}
 {busy&&<p role="status">{busy}</p>}{err&&<p role="alert">{err}</p>}{result&&<p role="status">{result}</p>}
 {!reader&&<div><button className="button button-primary" disabled={!!busy||!pdf||editing&&!marks.length||extract&&!out} onClick={()=>void download()}>{images?"Download images ZIP":extract?"Download TXT":compress?(flatten?"Flatten and compress":"Compress and save"):"Download PDF"}</button></div>}
 </div>;
}
