"use client";
import dynamic from "next/dynamic";
import type {Tool} from "@/lib/catalog";
import {useState,useEffect,useRef} from "react";
import {FileUp} from "lucide-react";
import {takeFiles,validateFiles,acceptFor,fileSize,MAX_BATCH_BYTES} from "@/lib/files";
import {recordRecent} from "@/lib/personal";
import {rememberFiles} from "@/lib/local-files";
import {restoreWorkspaceFiles,saveWorkspaceFiles} from "@/lib/workspace-drafts";
import type {EditorProps} from "./studio/common";
const editors={
 "video-clip":dynamic<EditorProps>(()=>import("./studio/video-clip")),
 "lead-follow-up":dynamic<EditorProps>(()=>import("./studio/lead-follow-up")),
 "ai-usage-log":dynamic<EditorProps>(()=>import("./studio/ai-usage-log")),
 "recall":dynamic<EditorProps>(()=>import("./studio/recall")),
 "regional-text":dynamic<EditorProps>(()=>import("./studio/regional-text")),
 "sales-analysis":dynamic<EditorProps>(()=>import("./studio/sales-analysis")),
 "prompt-output-eval":dynamic<EditorProps>(()=>import("./studio/prompt-output-eval")),
 "subtitle-studio":dynamic<EditorProps>(()=>import("./studio/subtitle-studio")),
 "invoice-review":dynamic<EditorProps>(()=>import("./studio/invoice-review")),
 "career":dynamic<EditorProps>(()=>import("./studio/career")),
 "regional-voice":dynamic<EditorProps>(()=>import("./studio/regional-voice")),
 office:dynamic<EditorProps>(()=>import("./studio/office")),
 "csv-reshape":dynamic<EditorProps>(()=>import("./studio/csv-reshape")),
 "csv-schema":dynamic<EditorProps>(()=>import("./studio/csv-schema")),
 "csv-delimiters":dynamic<EditorProps>(()=>import("./studio/csv-delimiters")),
 "csv-reconciliation":dynamic<EditorProps>(()=>import("./studio/csv-reconciliation")),
 life:dynamic<EditorProps>(()=>import("./studio/life")),
 games:dynamic<EditorProps>(()=>import("./studio/games")),
 code:dynamic<EditorProps>(()=>import("./studio/code")),
 advanced:dynamic<EditorProps>(()=>import("./studio/advanced")),
 colors:dynamic<EditorProps>(()=>import("./studio/colors")),
 photo:dynamic<EditorProps>(()=>import("./studio/photo")),
 pdf:dynamic<EditorProps>(()=>import("./studio/pdf")),
 files:dynamic<EditorProps>(()=>import("./studio/files")),
 organize:dynamic<EditorProps>(()=>import("./studio/organize")),
 media:dynamic<EditorProps>(()=>import("./studio/media"))
};
export function Studio({tool}:{tool:Tool}){
  const [files,setFiles]=useState<File[]>([]);
  const [error,setError]=useState("");
  const [revision,restart]=useState(0);
  const picker=useRef<HTMLInputElement>(null);
  const token=useRef(0);
  async function add(selected:File[]){
    if(!selected.length)return;
    const request=++token.current;
    const list=tool.multiple?[...files,...selected]:selected;
    try{
      if(tool.input==="file")await validateFiles(tool,list);
      if(request!==token.current)return;
      if(tool.input==="file")await saveWorkspaceFiles(tool.id,list);
      if(request!==token.current)return;
      setFiles(list);restart(n=>n+1);setError("");
      if(tool.input==="file")rememberFiles(selected,tool.id);
    }catch(e){setError(e instanceof Error?e.message:"Unable to open file.");}
  }
  useEffect(()=>{
    recordRecent(tool.id);
    const staged=takeFiles(tool.id);
    if(staged.length){void add(staged);return;}
    if(tool.input!=="file")return;
    let cancelled=false;
    const current=token.current;
    void restoreWorkspaceFiles(tool.id).then(async saved=>{
      if(cancelled||current!==token.current||!saved.length)return;
      try{
        await validateFiles(tool,saved);
        if(!cancelled&&current===token.current)setFiles(saved);
      }catch{/* Old files may no longer match this studio. */}
    });
    return ()=>{cancelled=true;};
  },[tool.id]);
  const Editor=editors[tool.studio!];
  const accept=tool.id==="zip-extract"?".zip":tool.studio==="media"?(tool.id==="video-frame"?"video/*":"audio/*"):acceptFor(tool.formats);
  const fileLabel=tool.studio==="media"?(tool.id==="video-frame"?"a video":"an audio file"):tool.id==="zip-extract"?"a ZIP archive":tool.formats?.join(", ")??"files";
  const ready=files.length || !tool.input || ["text-to-pdf","html-format","invoice-batch-review","lead-follow-up"].includes(tool.id) || tool.category==="data";
  return <div className="visual-studio panel" onDragOver={e=>{if(tool.input==="file")e.preventDefault();}} onDrop={e=>{if(tool.input==="file"){e.preventDefault();void add(Array.from(e.dataTransfer.files));}}}>
    {tool.input==="file"&&<div className={"visual-loader "+(files.length?"loaded":"")}>
      <input ref={picker} hidden aria-label="Open local file" type="file" accept={accept} multiple={tool.multiple} onChange={e=>{void add(Array.from(e.target.files??[]));e.target.value="";}}/>
      <button className="button button-primary" onClick={()=>picker.current?.click()}><FileUp size={17}/>{files.length?tool.multiple?"Add files":"Replace file":tool.multiple?"Choose files":"Choose a file"}</button>
      <span>{files.length?files.length===1?files[0].name:files.length+" files":"or drop "+fileLabel+" here · "+fileSize(tool.maxBytes)+" per file"}{tool.multiple&&<small> · Up to {tool.maxFiles} files, {fileSize(tool.maxInputBatchBytes ?? MAX_BATCH_BYTES)} total</small>}</span>
      {!!files.length&&<button className="button button-outline" onClick={()=>{token.current++;setFiles([]);void saveWorkspaceFiles(tool.id,[]);restart(n=>n+1);setError("");}}>Clear</button>}
    </div>}
    {error&&<p className="form-error" role="alert">{error}</p>}
    {!!ready && <Editor key={revision} id={tool.id} files={files}/>}
  </div>;
}
