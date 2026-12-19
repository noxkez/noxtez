"use client";
import dynamic from "next/dynamic";
import type {Tool} from "@/lib/catalog";
import {useState,useEffect,useRef} from "react";
import {FileUp} from "lucide-react";
import {takeFiles,validateFiles,acceptFor,fileSize,MAX_BATCH_BYTES} from "@/lib/files";
import {recordRecent} from "@/lib/personal";
import {rememberFiles} from "@/lib/local-files";
import {clearActiveTabFiles,discardActiveTabFiles,readActiveTabFiles,saveActiveTabFiles} from "@/lib/active-tab-files";
import {allowsGenericDraft} from "@/lib/tool-draft-policy";
import {clearTextDraft,forgetWorkspaceFileDraft,readTextDraft,restoreWorkspaceFileDraft,saveWorkspaceFiles} from "@/lib/workspace-drafts";
import {forgetPersistentToolDraft,readPersistentToolDraft,savePersistentToolDraft} from "@/lib/persistent-tool-drafts";
import {bindPersistentStudioEdits} from "./studio/edit-draft";
import type {EditorProps} from "./studio/common";
import {SourceFilePreviews} from "./source-file-previews";
const editors={
 "video-clip":dynamic<EditorProps>(()=>import("./studio/video-clip")),
 "video-compress":dynamic<EditorProps>(()=>import("./studio/video-compress")),
 "video-inspection":dynamic<EditorProps>(()=>import("./studio/video-inspection")),
 "video-extract-audio":dynamic<EditorProps>(()=>import("./studio/video-audio")),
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
// These editors already show the selected source in their own workspace.
const studioSourcePreview=new Set(["photo","pdf","media","video-clip","video-compress"]);
export function Studio({tool}:{tool:Tool}){
  const [files,setFiles]=useState<File[]>([]);
  const [editDraftId,setEditDraftId]=useState<string>();
  const [retainEdits,setRetainEdits]=useState(false);
  const [inlineConsent,setInlineConsent]=useState(false);
  const [recoveryBusy,setRecoveryBusy]=useState(false);
  const [recoveryIssue,setRecoveryIssue]=useState("");
  const [deviceRevision,setDeviceRevision]=useState<string>();
  const [deviceActive,setDeviceActive]=useState(false);
  const [deviceReady,setDeviceReady]=useState(false);
  const [deviceEditId,setDeviceEditId]=useState<string>();
  const deviceEdits=useRef<ReturnType<typeof bindPersistentStudioEdits>|undefined>(undefined);
  const activeKey="tool:"+tool.id;
  const allowsActiveRecovery=tool.input==="file"&&allowsGenericDraft(tool);
  const editDraftSupported=tool.studio==="photo"||tool.studio==="pdf"||tool.studio==="advanced";
  const [error,setError]=useState("");
  const [revision,restart]=useState(0);
  const picker=useRef<HTMLInputElement>(null);
  const token=useRef(0);
  const stagedInput=useRef<File[]>([]);
  function enableDeviceEdits(revision:string,source:File[],text:string){
    if(!editDraftSupported)return;
    const binding=bindPersistentStudioEdits(tool.id,revision,source,text,error=>{
      if(deviceEdits.current===binding)setRecoveryIssue(error instanceof Error?error.message:"Could not save edits on this device. Export your work.");
    });
    deviceEdits.current=binding;setDeviceEditId(binding.id);
  }
  async function closeDeviceEdits(){
    const binding=deviceEdits.current;
    if(!binding)return deviceRevision;
    const latest=await binding.close();
    if(deviceEdits.current===binding){
      deviceEdits.current=undefined;setDeviceEditId(undefined);setDeviceRevision(latest);
    }
    return latest;
  }
  async function add(selected:File[]){
    if(!selected.length)return;
    const request=++token.current;
    setRecoveryBusy(false);setRecoveryIssue("");
    const list=tool.multiple?[...files,...selected]:selected;
    try{
      if(tool.input==="file")await validateFiles(tool,list);
      if(request!==token.current)return;
      await closeDeviceEdits();
      if(request!==token.current)return;
      if(allowsActiveRecovery&&!await saveActiveTabFiles(activeKey,list.some(file=>file.name.startsWith("clipboard."))?[]:list)&&request===token.current)
        setRecoveryIssue("This file is open, but the browser could not keep it for refresh.");
      if(request!==token.current)return;
      if(editDraftId)clearTextDraft(editDraftId);
      setEditDraftId(undefined);setRetainEdits(false);setInlineConsent(false);setDeviceActive(false);
      setFiles(list);restart(n=>n+1);setError("");
      if(tool.input==="file")rememberFiles(selected,tool.id);
    }catch(e){setError(e instanceof Error?e.message:"Unable to open file.");}
  }
  useEffect(()=>{
    recordRecent(tool.id);
    const next=takeFiles(tool.id);
    if(next.length)stagedInput.current=next;
    const staged=stagedInput.current;
    if(staged.length)void add(staged);
    if(tool.input!=="file")return;
    let cancelled=false;
    const current=token.current;
    // The source actually open in this tab takes precedence over an older
    // durable copy. Opening it does not create or replace that durable copy.
    void Promise.all([allowsActiveRecovery?readActiveTabFiles(activeKey):null,restoreWorkspaceFileDraft(tool.id),readPersistentToolDraft(tool.id).catch(()=>undefined)]).then(async ([source,tabCopy,deviceCopy])=>{
      if(cancelled)return;
      setDeviceRevision(deviceCopy?.revision);setDeviceReady(true);
      if(staged.length||current!==token.current)return;
      if(source!==null){
        try{
          if(source.length)await validateFiles(tool,source);
          if(!cancelled&&current===token.current)setFiles(source);
        }catch{if(!cancelled&&current===token.current)setRecoveryIssue("The file in this tab no longer matches the tool’s limits.");}
        return;
      }
      for(const saved of [deviceCopy,tabCopy]){
        if(!saved?.files.length)continue;
        try{
          await validateFiles(tool,saved.files);
          if(cancelled||current!==token.current)return;
          const fromTab=saved===tabCopy;
          const key=editDraftSupported&&fromTab&&saved.revision?"studio:"+saved.revision:undefined;
          setEditDraftId(key);setRetainEdits(!!key&&!!readTextDraft(key));
          setInlineConsent(fromTab&&tabCopy?.consent==="tab");
          setDeviceActive(!fromTab);
          if(!fromTab&&deviceCopy)enableDeviceEdits(deviceCopy.revision,deviceCopy.files,deviceCopy.text);
          setFiles(saved.files);
          return;
        }catch{/* Old files may no longer match this studio. */}
      }
    });
    return ()=>{cancelled=true;++token.current;const binding=deviceEdits.current;deviceEdits.current=undefined;if(binding)void binding.close();};
  },[tool.id]);
  async function removeLegacyInlineRecovery(){
    if(recoveryBusy||!inlineConsent||!editDraftId)return;
    const current=token.current;
    setRecoveryBusy(true);setRecoveryIssue("");
    try{
      await forgetWorkspaceFileDraft(tool.id,editDraftId.slice("studio:".length));
      clearTextDraft(editDraftId);
      if(current===token.current){setEditDraftId(undefined);setRetainEdits(false);setInlineConsent(false);}
    }catch(issue){
      if(current===token.current)setRecoveryIssue(issue instanceof Error?issue.message:"Could not remove the legacy tab copy.");
    }finally{if(current===token.current)setRecoveryBusy(false);}
  }
  async function forgetLegacyStudioCopy(){
    const tabCopy=await restoreWorkspaceFileDraft(tool.id);
    if(tabCopy?.revision){
      await forgetWorkspaceFileDraft(tool.id,tabCopy.revision);
      clearTextDraft("studio:"+tabCopy.revision);
    }
    setEditDraftId(undefined);setRetainEdits(false);setInlineConsent(false);
  }
  async function changeDeviceRecovery(enabled:boolean){
    if(recoveryBusy||!deviceReady||!files.length)return;
    const current=token.current;
    setRecoveryBusy(true);setRecoveryIssue("");
    try{
      if(!enabled){
        const latest=await closeDeviceEdits();
        if(!latest)return;
        await forgetLegacyStudioCopy();
        await forgetPersistentToolDraft(tool.id,latest);
        if(allowsActiveRecovery)await saveActiveTabFiles(activeKey,files.some(file=>file.name.startsWith("clipboard."))?[]:files);
        if(current===token.current){setDeviceRevision(undefined);setDeviceActive(false);}
        return;
      }
      const draft=await savePersistentToolDraft(tool.id,{files},deviceRevision??null);
      if(current!==token.current){await forgetPersistentToolDraft(tool.id,draft);return;}
      if(allowsActiveRecovery)await discardActiveTabFiles(activeKey);
      if(current!==token.current)return;
      setDeviceRevision(draft);setDeviceActive(true);enableDeviceEdits(draft,files,"");
    }catch(issue){
      if(current===token.current)setRecoveryIssue(issue instanceof Error?issue.message:"Could not update recovery on this device.");
    }finally{if(current===token.current)setRecoveryBusy(false);}
  }
  async function clearFiles(){
    if(recoveryBusy||!deviceReady)return;
    const current=++token.current;
    setRecoveryBusy(true);setRecoveryIssue("");
    try{
      const latest=await closeDeviceEdits();
      let activeClearFailed=false;
      if(allowsActiveRecovery){try{await clearActiveTabFiles(activeKey);}catch{activeClearFailed=true;}}
      if(latest)await forgetPersistentToolDraft(tool.id,latest);
      if(inlineConsent&&editDraftId)await forgetWorkspaceFileDraft(tool.id,editDraftId.slice("studio:".length));
      else await saveWorkspaceFiles(tool.id,[]);
      if(current!==token.current)return;
      if(editDraftId)clearTextDraft(editDraftId);
      setFiles([]);setEditDraftId(undefined);setRetainEdits(false);setInlineConsent(false);setDeviceRevision(undefined);setDeviceActive(false);restart(n=>n+1);setError("");
      if(activeClearFailed)setRecoveryIssue("The file is closed, but the browser could not confirm erasing its recovery copy. Try clearing local data in Settings.");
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
      {!!files.length&&<button className="button button-outline" disabled={recoveryBusy||!deviceReady} onClick={()=>void clearFiles()}>Clear</button>}
    </div>}
    {error&&<p className="form-error" role="alert">{error}</p>}
    {files.length===1&&editDraftSupported&&!deviceActive&&inlineConsent&&<label className="visual-row"><span><input type="checkbox"
      checked={inlineConsent} disabled={recoveryBusy} onChange={()=>void removeLegacyInlineRecovery()}/>
      {" "}Legacy tab copy enabled</span><small>This previously opted-in copy still uses its original expiry. Uncheck to remove it. The device copy below has no fixed expiry.</small></label>}
    {tool.input==="file"&&!!files.length&&<label className="visual-row"><span><input type="checkbox" checked={deviceActive} disabled={recoveryBusy||!deviceReady}
      onChange={event=>void changeDeviceRecovery(event.target.checked)}/>
      {" "}{editDraftSupported?"Keep this file and supported edits on this device":files.length===1?"Keep this file on this device":"Keep these files on this device"}</span><small>Restore {editDraftSupported?"this file and supported edits":"the original "+(files.length===1?"file":"files")} when you return in this browser, with no fixed expiry. {editDraftSupported?"Export signatures, overlays and other unsupported PDF edits before leaving.":"Edits and settings are not saved by this option."} Uncheck, use Clear, or clear local data in Settings to remove the copy.
      {deviceRevision&&!deviceActive&&" Another copy is saved for this tool. Checking this box replaces it with the current files."}</small></label>}
    {recoveryIssue&&<p className="form-error" role="alert">{recoveryIssue}</p>}
    {!!files.length&&editDraftId&&retainEdits&&!inlineConsent&&!deviceActive&&<label className="visual-row"><span><input type="checkbox" checked={retainEdits} onChange={event=>{
      if(event.target.checked)return;
      clearTextDraft(editDraftId);
      setRetainEdits(false);
    }}/> Keep these edits in this tab</span><small>Photo adjustments, page order, and up to 40 PDF text marks, notes, checks or highlights. Export other PDF edits and signatures before refreshing.</small></label>}
    {files.length>0&&!studioSourcePreview.has(tool.studio!)&&<SourceFilePreviews files={files}/>}
    {!!ready && <Editor key={revision} id={tool.id} files={files} editDraftId={deviceEditId??(retainEdits?editDraftId:undefined)}/>}
  </div>;
}
