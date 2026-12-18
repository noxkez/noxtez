"use client";
import dynamic from "next/dynamic";
import type {Tool} from "@/lib/catalog";
import {useState,useEffect,useRef} from "react";
import {FileUp} from "lucide-react";
import {takeFiles,validateFiles,acceptFor,fileSize,MAX_BATCH_BYTES} from "@/lib/files";
import {recordRecent} from "@/lib/personal";
import {rememberFiles} from "@/lib/local-files";
import {clearTextDraft,forgetWorkspaceFileDraft,readTextDraft,restoreWorkspaceFileDraft,saveTextDraft,saveWorkspaceFiles} from "@/lib/workspace-drafts";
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
  const [editDraftId,setEditDraftId]=useState<string>();
  const [retainEdits,setRetainEdits]=useState(false);
  const [inlineConsent,setInlineConsent]=useState(false);
  const [recoveryBusy,setRecoveryBusy]=useState(false);
  const [recoveryIssue,setRecoveryIssue]=useState("");
  const editDraftSupported=tool.studio==="photo"||tool.studio==="pdf"||tool.studio==="advanced";
  const [error,setError]=useState("");
  const [revision,restart]=useState(0);
  const picker=useRef<HTMLInputElement>(null);
  const token=useRef(0);
  async function add(selected:File[]){
    if(!selected.length)return;
    const request=++token.current;
    setRecoveryBusy(false);setRecoveryIssue("");
    const list=tool.multiple?[...files,...selected]:selected;
    try{
      if(tool.input==="file")await validateFiles(tool,list);
      if(request!==token.current)return;
      const key=tool.input==="file"?await saveWorkspaceFiles(tool.id,list):undefined;
      if(request!==token.current)return;
      if(editDraftId)clearTextDraft(editDraftId);
      setEditDraftId(editDraftSupported&&key?"studio:"+key:undefined);setRetainEdits(false);setInlineConsent(false);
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
    void restoreWorkspaceFileDraft(tool.id).then(async saved=>{
      if(cancelled||current!==token.current||!saved?.files.length)return;
      try{
        await validateFiles(tool,saved.files);
        if(!cancelled&&current===token.current){
          const key=editDraftSupported&&saved.revision?"studio:"+saved.revision:undefined;
          setEditDraftId(key);setRetainEdits(!!key&&!!readTextDraft(key));setInlineConsent(saved.consent==="tab");setFiles(saved.files);
        }
      }catch{/* Old files may no longer match this studio. */}
    });
    return ()=>{cancelled=true;};
  },[tool.id]);
  async function changeInlineRecovery(enabled:boolean){
    if(recoveryBusy||files.length!==1)return;
    const current=token.current;
    setRecoveryBusy(true);setRecoveryIssue("");
    try{
      if(!enabled){
        if(!editDraftId)return;
        await forgetWorkspaceFileDraft(tool.id,editDraftId.slice("studio:".length));
        clearTextDraft(editDraftId);
        if(current===token.current){setEditDraftId(undefined);setRetainEdits(false);setInlineConsent(false);}
        return;
      }
      const draft=await saveWorkspaceFiles(tool.id,files,"tab");
      if(!draft)throw Error("Local storage is unavailable or this file exceeds the 25 MB recovery limit.");
      if(current!==token.current){await forgetWorkspaceFileDraft(tool.id,draft);return;}
      const id="studio:"+draft;
      if(!saveTextDraft(id,{text:"",values:{}})){
        await forgetWorkspaceFileDraft(tool.id,draft);
        throw Error("Local storage is unavailable. This file has not been kept.");
      }
      setEditDraftId(id);setRetainEdits(true);setInlineConsent(true);
    }catch(issue){
      if(current===token.current)setRecoveryIssue(issue instanceof Error?issue.message:"Could not update local recovery.");
    }finally{if(current===token.current)setRecoveryBusy(false);}
  }
  async function clearFiles(){
    if(recoveryBusy)return;
    const current=++token.current;
    setRecoveryBusy(true);setRecoveryIssue("");
    try{
      if(inlineConsent&&editDraftId)await forgetWorkspaceFileDraft(tool.id,editDraftId.slice("studio:".length));
      else await saveWorkspaceFiles(tool.id,[]);
      if(current!==token.current)return;
      if(editDraftId)clearTextDraft(editDraftId);
      setFiles([]);setEditDraftId(undefined);setRetainEdits(false);setInlineConsent(false);restart(n=>n+1);setError("");
    }catch{
      if(current===token.current)setRecoveryIssue("The browser could not remove the local draft. Try again.");
    }finally{if(current===token.current)setRecoveryBusy(false);}
  }
  const Editor=editors[tool.studio!];
  const accept=tool.id==="zip-extract"?".zip":tool.studio==="media"?(tool.id==="video-frame"?"video/*":"audio/*"):acceptFor(tool.formats);
  const fileLabel=tool.studio==="media"?(tool.id==="video-frame"?"a video":"an audio file"):tool.id==="zip-extract"?"a ZIP archive":tool.formats?.join(", ")??"files";
  const ready=files.length || !tool.input || ["text-to-pdf","html-format","invoice-batch-review","lead-follow-up"].includes(tool.id) || tool.category==="data";
  return <div className="visual-studio panel" onDragOver={e=>{if(tool.input==="file")e.preventDefault();}} onDrop={e=>{if(tool.input==="file"){e.preventDefault();void add(Array.from(e.dataTransfer.files));}}}>
    {tool.input==="file"&&<div className={"visual-loader "+(files.length?"loaded":"")}>
      <input ref={picker} hidden aria-label="Open local file" type="file" accept={accept} multiple={tool.multiple} onChange={e=>{void add(Array.from(e.target.files??[]));e.target.value="";}}/>
      <button className="button button-primary" onClick={()=>picker.current?.click()}><FileUp size={17}/>{files.length?tool.multiple?"Add files":"Replace file":tool.multiple?"Choose files":"Choose a file"}</button>
      <span>{files.length?files.length===1?files[0].name:files.length+" files":"or drop "+fileLabel+" here · "+fileSize(tool.maxBytes)+" per file"}{tool.multiple&&<small> · Up to {tool.maxFiles} files, {fileSize(tool.maxInputBatchBytes ?? MAX_BATCH_BYTES)} total</small>}</span>
      {!!files.length&&<button className="button button-outline" disabled={recoveryBusy} onClick={()=>void clearFiles()}>Clear</button>}
    </div>}
    {error&&<p className="form-error" role="alert">{error}</p>}
    {files.length===1&&editDraftSupported&&(!editDraftId||inlineConsent)&&<label className="visual-row"><span><input type="checkbox"
      checked={inlineConsent} disabled={recoveryBusy} onChange={event=>void changeInlineRecovery(event.target.checked)}/>
      {" "}Keep this file and edits through refresh</span><small>Recover this file and supported edits in this tab for up to 12 hours. Stored on this device, not uploaded. Uncheck to forget. Export signatures and other PDF edits before refreshing.</small></label>}
    {recoveryIssue&&<p className="form-error" role="alert">{recoveryIssue}</p>}
    {!!files.length&&editDraftId&&!inlineConsent&&<label className="visual-row"><span><input type="checkbox" checked={retainEdits} onChange={event=>{
      const checked=event.target.checked;
      if(checked)saveTextDraft(editDraftId,{text:"",values:{}});
      else clearTextDraft(editDraftId);
      setRetainEdits(checked);
    }}/> Keep these edits in this tab</span><small>Photo adjustments, page order, and up to 40 PDF text marks, notes, checks or highlights. Export other PDF edits and signatures before refreshing.</small></label>}
    {!!ready && <Editor key={revision} id={tool.id} files={files} editDraftId={retainEdits?editDraftId:undefined}/>}
  </div>;
}
