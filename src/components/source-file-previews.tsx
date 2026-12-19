"use client";

import {useEffect,useState} from "react";
import {inspectFile,type FileInspection} from "@/lib/files";
import {trayRasterMime} from "@/lib/tray-preview";
import {TrayFilePreview,trayFileDetails} from "./tray-file-preview";
import styles from "./source-file-previews.module.css";

const excerptBytes=4096,excerptLines=12;
const plainTextFormats=new Set(["TEXT","CSV","JSON","HTML","SRT","VTT"]);
type Preview={file:File;inspected:FileInspection;text?:string;partial?:boolean};

async function inspectPreview(file:File):Promise<Preview>{
  const inspected=await inspectFile(file);
  if(!inspected.format||inspected.issue||!plainTextFormats.has(inspected.format))return {file,inspected};
  try{
    const source=await file.slice(0,excerptBytes).arrayBuffer();
    const text=new TextDecoder("utf-8",{fatal:true}).decode(source,{stream:file.size>source.byteLength});
    const lines=text.split(/\r\n|\r|\n/);
    return {file,inspected,text:lines.slice(0,excerptLines).join("\n"),partial:file.size>source.byteLength||lines.length>excerptLines};
  }catch{return {file,inspected};}
}

function OpenPreview({file}:{file:File}){
  const [loaded,setLoaded]=useState<Preview|null>(null);
  useEffect(()=>{
    let active=true;
    void inspectPreview(file).then(result=>{if(active)setLoaded(result);});
    return ()=>{active=false;};
  },[file]);
  const preview=loaded?.file===file?loaded:null;
  if(!preview)return <p className="muted" role="status">Reading preview…</p>;
  const {inspected,text,partial}=preview;
  const renderedInTray=Boolean(trayRasterMime(file,inspected))||inspected.format==="AUDIO"||inspected.format==="VIDEO"||inspected.format==="PDF";
  return <div className={styles.body}>
    <p className={styles.meta}>{trayFileDetails(file,inspected)}</p>
    {text!==undefined?<>
      <pre className={styles.excerpt} aria-label="Plain text source preview">{text||"(No text in this excerpt.)"}</pre>
      <small className="muted">{partial?"Showing the beginning only.":"Read-only text preview."}</small>
    </>:<>
      <div className={styles.surface}><TrayFilePreview file={file} inspected={inspected}/></div>
      {(!renderedInTray||inspected.issue)&&<small className="muted">Inline preview unavailable for this file. It may still be supported by this tool.</small>}
    </>}
  </div>;
}

export function SourceFilePreviews({files}:{files:readonly File[]}){
  const [open,setOpen]=useState(false);
  const [selected,setSelected]=useState(0);
  const index=Math.min(selected,Math.max(0,files.length-1));
  useEffect(()=>{if(!files.length){setOpen(false);setSelected(0);}},[files.length]);
  if(!files.length)return null;
  const file=files[index];
  return <details className={styles.details} open={open} onToggle={event=>setOpen(event.currentTarget.open)} data-testid="source-file-previews">
    <summary>{files.length===1?"Preview source file":"Preview source files"}</summary>
    {open&&<div className={styles.content}>
      {files.length>1&&<label className="field"><span>Preview file</span><select value={index} onChange={event=>setSelected(Number(event.currentTarget.value))}>
        {files.map((entry,position)=><option value={position} key={position}>{position+1}. {entry.name}</option>)}
      </select></label>}
      <OpenPreview file={file}/>
    </div>}
  </details>;
}
