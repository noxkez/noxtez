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
  const [selected,setSelected]=useState<File|null>(null);
  const file=selected&&files.includes(selected)?selected:files[0];
  useEffect(()=>{if(selected&&!files.includes(selected))setSelected(null);},[files,selected]);
  if(!file)return null;
  const index=files.indexOf(file);
  return <section className={styles.panel} aria-label="Source file preview" data-testid="source-file-previews">
    <h3>Source file preview</h3>
    <div className={styles.content}>
      {files.length>1&&<label className="field"><span>Preview file</span><select value={index} onChange={event=>setSelected(files[Number(event.currentTarget.value)]??null)}>
        {files.map((entry,position)=><option value={position} key={position}>{position+1}. {entry.name}</option>)}
      </select></label>}
      <OpenPreview file={file}/>
    </div>
  </section>;
}
