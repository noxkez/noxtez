"use client";

import { ArrowDown, ArrowUp, Clipboard, Download, FileUp, Play, Star, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Tool } from "@/lib/catalog";
import { toolFileFormatSpec, fileSize, takeFiles, validateFiles, MAX_BATCH_BYTES } from "@/lib/files";
import {discardActiveTabFiles,readActiveTabFiles,saveActiveTabFiles} from "@/lib/active-tab-files";
import {SourceFilePreviews} from "./source-file-previews";
import {clearTextDraft,readTextDraft,restoreWorkspaceFiles,saveWorkspaceFiles} from "@/lib/workspace-drafts";
import {rememberFiles} from "@/lib/local-files";
import {allowsGenericDraft,allowsGenericDraftText,genericDraftOptions} from "@/lib/tool-draft-policy";
import {forgetPersistentToolDraft,readPersistentToolDraft,savePersistentToolDraft} from "@/lib/persistent-tool-drafts";
import { recordRecent, toggleFavorite, usePersonal } from "@/lib/personal";
import type { ToolOutput, ToolRequest } from "@/engine/types";

export function FavoriteButton({ id }: { id: string }) {
  const saved = usePersonal().favorite.includes(id);
  return <button className={"button button-outline favorite-button " + (saved ? "is-saved" : "")} aria-pressed={saved} onClick={() => toggleFavorite(id)}><Star size={17} fill={saved ? "currentColor" : "none"}/>{saved ? "Saved" : "Save tool"}</button>;
}

export function ToolWorkspace({ tool, workflow }: { tool:Tool; workflow?:"csv-cleanup" }) {
  const [files,setFiles] = useState<File[]>([]);
  const [text,setText] = useState("");
  const [values,setValues] = useState(Object.fromEntries((tool.fields ?? []).map(field => [field.key,field.default])));
  const [keepDraft,setKeepDraft] = useState(false);
  const [draftNotice,setDraftNotice] = useState("");
  const [draftPending,setDraftPending] = useState(false);
  const draftRevision=useRef<string|null>(null);
  const draftWrites=useRef(Promise.resolve());
  const keepDraftRef=useRef(false);
  const skipDraftEffect=useRef(false);
  const draftVersion=useRef(0);
  const initialFile=useRef<File[]>([]);
  const recoveryAction=useRef(0);
  const draftKey=workflow?"workflow:"+workflow:tool.id;
  const activeKey="tool:"+draftKey;
  const suppressKey="noxtez:tool-draft-suppressed:"+draftKey;
  const allowsRecovery=allowsGenericDraft(tool);
  function suppressed(){
    try{return sessionStorage.getItem(suppressKey)==="1";}catch{return true;}
  }
  function suppress(value:boolean){
    try {
      if(value)sessionStorage.setItem(suppressKey,"1");
      else sessionStorage.removeItem(suppressKey);
    }catch{/* The current UI still respects the change. */}
  }
  const [output,setOutput] = useState<ToolOutput | null>(null);
  const [error,setError] = useState("");
  const [status,setStatus] = useState("");
  const [busy,setBusy] = useState(false);
  const active = useRef<{ worker:Worker; timer: ReturnType<typeof setTimeout> } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const generation = useRef(0);
  const queueFiles = useRef<File[]>([]);
  const fileQueue = useRef(Promise.resolve());
  const [reading,setReading] = useState(false);
  const [ready,setReady] = useState(false);
  const locked = !ready || reading || busy || draftPending;
  const outputText = output?.text?.length ? output.text : output?.rows?.length ? output.rows.map(row => Object.values(row).join("\t")).join("\n") : output?.text;

  function cleanup() {
    if (!active.current) return;
    active.current.worker.terminate();
    clearTimeout(active.current.timer);
    active.current = null;
  }

  function setDraftEnabled(value:boolean) {
    keepDraftRef.current=value;
    setKeepDraft(value);
  }
  function inputForDraft(){
    if(tool.input==="text"&&!allowsGenericDraftText(tool,text)){
      throw new Error("This input looks like it contains credentials. These changes were not saved.");
    }
    return {text:tool.input==="text"?text:"",files:tool.input==="file"?files:[],values:genericDraftOptions(tool,values)};
  }
  function applyDraftOptions(stored:Record<string,string>) {
    setValues({...Object.fromEntries((tool.fields??[]).map(field=>[field.key,field.default])),...genericDraftOptions(tool,stored)});
  }

  useEffect(() => {
    let cancelled=false,timedOut=false;
    const startingGeneration=generation.current,startingAction=recoveryAction.current;
    const canRestore=()=>!cancelled&&generation.current===startingGeneration&&recoveryAction.current===startingAction;
    const deadline=window.setTimeout(()=>{
      timedOut=true;
      setDraftNotice("Browser recovery is taking longer. You can still open and use files normally.");
      setReady(true);
    },2000);
    const next=takeFiles(tool.id);
    if(next.length)initialFile.current=next;
    const staged=initialFile.current;
    async function restore(){
      if(staged.length){
        // A fresh Home handoff always wins, without silently replacing
        // an already saved browser copy of a different file.
        suppress(true);
        void addFiles(staged);
        return;
      }
      if(!allowsRecovery){clearTextDraft(tool.id);return;}
      if(tool.input==="file"){
        const source=await readActiveTabFiles(activeKey);
        if(!canRestore())return;
        if(source!==null){
          try{
            if(source.length)await validateFiles(tool,source);
            if(!canRestore())return;
            queueFiles.current=source;setFiles(source);
            if(source.length)setDraftNotice("Restored the file in this tab. Run the tool again to regenerate its result.");
          }catch{if(canRestore())setDraftNotice("The file in this tab no longer matches the tool’s limits.");}
          return;
        }
      }
      if(timedOut||!canRestore())return;
      const wasSuppressed=suppressed();
      try{
          const saved=await readPersistentToolDraft(draftKey);
          if(!canRestore()||timedOut)return;
          if(saved){
            if(saved.files.length)await validateFiles(tool,saved.files);
            if(!canRestore()||timedOut)return;
            if(tool.input==="text"&&!allowsGenericDraftText(tool,saved.text)){
              await forgetPersistentToolDraft(draftKey,saved.revision);
              if(canRestore()&&!timedOut)setDraftNotice("A saved draft appeared to contain credentials and was not restored.");
              return;
            }
            draftRevision.current=saved.revision;
            skipDraftEffect.current=true;
            queueFiles.current=tool.input==="file"?saved.files:[];
            setFiles(queueFiles.current);
            if(tool.input==="text"&&saved.text.length<=tool.maxBytes)setText(saved.text);
            applyDraftOptions(saved.values);
            setDraftEnabled(true);
            setDraftNotice("Restored your browser copy. Run the tool again to regenerate its result.");
            return;
          }
      }catch{
        if(!canRestore()||timedOut)return;
        setDraftNotice("A saved browser copy could not be opened.");
      }
      if(!wasSuppressed) {
        const legacy=readTextDraft(tool.id);
        if(legacy){
          if(tool.input==="text"&&legacy.text.length<=tool.maxBytes&&allowsGenericDraftText(tool,legacy.text))setText(legacy.text);
          else if(tool.input==="text"&&!allowsGenericDraftText(tool,legacy.text))clearTextDraft(tool.id);
          applyDraftOptions(legacy.values);
        }
        if(tool.input==="file"){
          const previous=await restoreWorkspaceFiles(tool.id);
          if(!canRestore()||timedOut||!previous.length)return;
          try{
            await validateFiles(tool,previous);
            if(!canRestore()||timedOut)return;
            queueFiles.current=previous;setFiles(previous);
          }catch{/* An old copy may not match current file limits. */}
        }
      }
    }
    void restore().finally(()=>{
      window.clearTimeout(deadline);
      if(!cancelled)setReady(true);
    });
    return ()=>{cancelled=true;window.clearTimeout(deadline);++generation.current;cleanup();};
  },[tool.id,draftKey]);

  useEffect(()=>{
    if(!keepDraft||!ready||!draftRevision.current)return;
    if(skipDraftEffect.current){skipDraftEffect.current=false;return;}
    const version=++draftVersion.current;
    let input:ReturnType<typeof inputForDraft>;
    try{input=inputForDraft();}
    catch(issue){setDraftNotice(issue instanceof Error?issue.message:"This input was not saved.");return;}
    setDraftNotice("Saving the latest changes on this device…");
    draftWrites.current=draftWrites.current.then(async()=>{
      const revision=draftRevision.current;
      if(!keepDraftRef.current||!revision||version!==draftVersion.current)return;
      try{
        draftRevision.current=await savePersistentToolDraft(draftKey,input,revision);
        if(version===draftVersion.current)setDraftNotice("Browser copy saved on this device.");
      }catch(issue){
        // Fail closed: never retry a stale autosave as a new browser copy.
        if(issue instanceof Error&&issue.message.includes("changed or was cleared")){
          draftRevision.current=null;
          setDraftEnabled(false);
          suppress(true);
          setDraftNotice(issue.message);
        }else if(version===draftVersion.current){
          setDraftNotice(issue instanceof Error?issue.message:"The browser could not save these changes.");
        }
      }
    });
  },[keepDraft,ready,text,files,values,draftKey]);

  async function toggleDraft(enable:boolean){
    if(draftPending)return;
    recoveryAction.current++;
    setDraftPending(true);
    setDraftNotice("");
    if(!enable){keepDraftRef.current=false;++draftVersion.current;}
    try{
      await draftWrites.current;
      if(enable){
        const input=inputForDraft();
        const existing=await readPersistentToolDraft(draftKey);
        draftRevision.current=await savePersistentToolDraft(draftKey,input,existing?.revision??null);
        clearTextDraft(tool.id);
        if(tool.input==="file"){
          await saveWorkspaceFiles(tool.id,[]);
          await discardActiveTabFiles(activeKey);
        }
        suppress(false);
        skipDraftEffect.current=true;
        setDraftEnabled(true);
        setDraftNotice("Browser copy saved on this device.");
      }else{
        const revision=draftRevision.current;
        if(revision)await forgetPersistentToolDraft(draftKey,revision);
        draftRevision.current=null;
        suppress(true);
        clearTextDraft(tool.id);
        if(tool.input==="file"){
          await saveWorkspaceFiles(tool.id,[]);
          await saveActiveTabFiles(activeKey,files.some(file=>file.name.startsWith("clipboard."))?[]:files);
        }
        setDraftEnabled(false);
        setDraftNotice(tool.input==="file"?"Browser copy removed. Your file can still be recovered in this tab until you remove it.":"Browser copy removed. Your current inputs are still open.");
      }
    }catch(issue){
      if(!enable)keepDraftRef.current=keepDraft;
      setDraftNotice(issue instanceof Error?issue.message:"The browser could not update your saved draft.");
    }finally{setDraftPending(false);}
  }

  function resetOutput() { setError(""); setStatus(""); setOutput(null); }
  function addFiles(incoming: FileList | File[]) {
    if (busy || !incoming.length) return;
    const selected = Array.from(incoming);
    const current = ++generation.current;
    setReading(true);
    resetOutput();
    fileQueue.current = fileQueue.current.then(async () => {
      if(current!==generation.current)return;
      try {
        await validateFiles(tool, selected);
        if(current!==generation.current)return;
        if (tool.input === "text") {
          const value = new TextDecoder("utf-8",{fatal:true}).decode(await selected[0].arrayBuffer());
          if (current === generation.current) setText(value);
        } else {
          const next = tool.multiple ? [...queueFiles.current,...selected] : selected;
          if (tool.multiple) await validateFiles(tool,next);
          if(current!==generation.current)return;
          // A newly opened file is tab-local. It never replaces a separately
          // kept browser copy unless the visitor explicitly chooses Keep again.
          if(keepDraftRef.current){
            ++draftVersion.current;draftRevision.current=null;setDraftEnabled(false);
          }
          if(allowsRecovery&&!await saveActiveTabFiles(activeKey,next.some(file=>file.name.startsWith("clipboard."))?[]:next)&&current===generation.current)
            setDraftNotice("This file is open, but the browser could not keep it for refresh.");
          if(current!==generation.current)return;
          queueFiles.current = next;
          setFiles(next);
        }
      } catch (issue) {
        if(current===generation.current)setError(issue instanceof Error ? issue.message : "Unable to read the selected files.");
      } finally {
        if (current === generation.current) setReading(false);
      }
    });
  }
  function reorder(index: number, delta: number) {
    recoveryAction.current++;
    resetOutput();
    const next = [...files];
    [next[index],next[index+delta]] = [next[index+delta],next[index]];
    queueFiles.current = next;
    setFiles(next);
    if(!keepDraftRef.current&&allowsRecovery)void saveActiveTabFiles(activeKey,next.some(file=>file.name.startsWith("clipboard."))?[]:next);
  }
  function start() {
    if (locked) return;
    recoveryAction.current++;
    resetOutput(); cleanup(); setBusy(true);
    try {
      const worker = new Worker(new URL("../engine/tool.worker.ts",import.meta.url),{ type:"module" });
      const finish = (issue?: string, result?: ToolOutput) => {
        cleanup(); setBusy(false);
        if (issue) setError(issue);
        else if (result) { setOutput(result); setStatus("Processing complete."); recordRecent(tool.id);if(!suppressed()&&allowsRecovery)rememberFiles(files,tool.id); }
      };
      active.current = { worker, timer:setTimeout(() => finish("Processing timed out. Try a smaller input."),45_000) };
      worker.onmessage = ({ data }: MessageEvent<{ error?:string; output?:ToolOutput }>) => finish(data.error,data.output);
      worker.onerror = () => finish("The browser could not start this tool. Refresh and try again.");
      worker.postMessage({ id:tool.id,text,values,files,workflow } satisfies ToolRequest);
    } catch { cleanup(); setBusy(false); setError("Local processing could not start in this browser."); }
  }
  async function copy() {
    if (outputText === undefined) return;
    try { await navigator.clipboard.writeText(outputText); setStatus("Copied to clipboard."); }
    catch { setStatus("Clipboard unavailable. Select the output to copy it."); }
  }
  function download(name: string, blob: Blob) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = name; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url),60_000);
  }
  const formatSpec = toolFileFormatSpec(tool);
  return <div className="processor">
    <section className="panel processor-input" aria-labelledby="input-heading">
      <div className="panel-header"><h2 id="input-heading">Input</h2>{!tool.input && tool.fields?.length && <button className="button button-outline action-small" type="button" disabled={locked} onClick={()=>{setValues(Object.fromEntries(tool.fields!.map(f=>[f.key,f.default])));resetOutput();}}>Reset examples</button>}{tool.input === "text" && tool.sample && <button className="button button-outline action-small" type="button" disabled={locked} onClick={() => { generation.current++; resetOutput(); setText(tool.sample!); }}>Use sample</button>}</div>
      <form className="processor-form" onSubmit={event => { event.preventDefault(); start(); }}>
        {(tool.input === "file" || (tool.input === "text" && tool.formats)) && <input ref={fileInput} hidden type="file" aria-label="Open local file" accept={formatSpec.accept} multiple={tool.multiple} onChange={event => { if (event.target.files) void addFiles(event.target.files); event.target.value = ""; }}/>}
        {tool.input === "text" && <label className="field"><span>Source text</span><textarea rows={5} value={text} aria-label="Source text" placeholder="Paste or type your input…" maxLength={tool.maxBytes} disabled={locked} onChange={event => { generation.current++; setText(event.target.value); resetOutput(); }}/></label>}
        {tool.input === "text" && tool.formats && <><button className="button button-outline action-small" type="button" disabled={locked} onClick={() => fileInput.current?.click()}><FileUp size={16}/> Open a local file</button><small className="muted">File formats: {formatSpec.label}</small></>}
        {tool.input === "file" && <div className="tool-drop" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); void addFiles(event.dataTransfer.files); }}>
          <FileUp size={25}/><button type="button" className="button button-outline" disabled={locked} onClick={() => fileInput.current?.click()}>{reading ? "Checking files…" : tool.multiple && files.length ? "Add more files" : tool.multiple ? "Choose files" : "Choose a file"}</button>
          <small>{formatSpec.label} · {formatSpec.browserDependent && "Browser codec support varies · "}Up to {fileSize(tool.maxBytes)} each</small>
          {tool.multiple && <small role="status">{files.length} of {tool.maxFiles} selected · {fileSize(tool.maxInputBatchBytes ?? MAX_BATCH_BYTES)} total limit</small>}
        </div>}
        {files.length > 0 && <ol className="processor-files file-list">{files.map((file,index) => <li key={file.name+index}>
          <span><b>{file.name}</b><small>{fileSize(file.size)}</small></span><div className="file-actions">
          {tool.multiple && <><button type="button" className="icon-button" aria-label={"Move " + file.name + " up"} disabled={locked || index === 0} onClick={() => reorder(index,-1)}><ArrowUp size={16}/></button><button type="button" className="icon-button" aria-label={"Move " + file.name + " down"} disabled={locked || index === files.length-1} onClick={() => reorder(index,1)}><ArrowDown size={16}/></button></>}
          <button type="button" className="icon-button" aria-label={"Remove " + file.name} disabled={locked} onClick={() => { recoveryAction.current++; resetOutput(); queueFiles.current = files.filter((_,i) => i !== index); setFiles(queueFiles.current); if(!keepDraftRef.current&&allowsRecovery)void saveActiveTabFiles(activeKey,queueFiles.current.some(file=>file.name.startsWith("clipboard."))?[]:queueFiles.current); }}><X size={16}/></button></div>
        </li>)}</ol>}
        <SourceFilePreviews files={files}/>
        {tool.fields && <div className="field-grid">{tool.fields.map(field => <label className={field.type==="json" ? "field full-row" : "field"} key={field.key}><span>{field.label}</span>
          {field.choices ? <select disabled={locked} value={values[field.key]} onChange={event => { recoveryAction.current++; setValues({ ...values,[field.key]:event.target.value }); resetOutput(); }}>{field.choices.map(choice => <option key={choice}>{choice}</option>)}</select> : field.type==="json" ? <textarea rows={3} maxLength={3000} value={values[field.key]} disabled={locked} onChange={event => { recoveryAction.current++; setValues({...values,[field.key]:event.target.value}); resetOutput(); }}/> : <input maxLength={3000} step="any" type={field.type} value={values[field.key]} disabled={locked} onChange={event => { recoveryAction.current++; setValues({ ...values,[field.key]:event.target.value }); resetOutput(); }}/>}
        </label>)}</div>}
        {allowsRecovery&&(!!tool.input||!!tool.fields?.length)&&<label className="visual-row"><span><input type="checkbox" checked={keepDraft} disabled={locked}
          onChange={event=>void toggleDraft(event.currentTarget.checked)}/> Keep a browser copy for this tool</span>
          <small>Files or text and supported options stay on this device until removed here or in Settings. Results, sensitive fields, and unsupported options aren’t saved. Don’t save secrets.</small></label>}
        {draftNotice&&<small role="status">{draftNotice}</small>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="processor-actions"><button className="button button-primary" type="submit" disabled={locked}><Play size={16}/>{busy ? "Processing…" : "Run tool"}</button>{busy && <button className="button button-outline" type="button" onClick={() => { cleanup(); setBusy(false); setStatus("Processing stopped."); }}>Stop</button>}</div>
      </form>
    </section>
    <section className="panel processor-output" aria-labelledby="output-heading">
      <div className="panel-header"><h2 id="output-heading">Result</h2>{outputText !== undefined && <button className="button button-outline action-small" onClick={() => void copy()}><Clipboard size={16}/> Copy</button>}</div>
      <div className="output-body" aria-busy={busy}>
        {!output && <div className="output-empty"><span className="tool-icon tone-violet"><Download size={20}/></span><p>{busy ? "Processing locally…" : "Your result will appear here."}</p></div>}
        {output?.rows && <div className="result-table"><table><thead><tr>{Object.keys(output.rows[0] ?? {}).map(key => <th key={key} scope="col">{key}</th>)}</tr></thead><tbody>{output.rows.map((row,index) => <tr key={index}>{Object.values(row).map((value,column) => <td key={column}>{value}</td>)}</tr>)}</tbody></table></div>}
        {!output?.rows && outputText !== undefined && <pre className="tool-output-text" tabIndex={0}>{outputText}</pre>}
        {output?.files?.[0]?.blob.type.startsWith("image/") && <Preview blob={output.files[0].blob}/>}
        {output?.files?.map((item,index) => <button className="button button-outline output-download" key={item.name+index} onClick={() => download(item.name,item.blob)}><Download size={16}/><span>{item.name}</span><small>{fileSize(item.blob.size)}</small></button>)}
        {output && outputText !== undefined && !output.files?.length && <button className="button button-outline" onClick={() => {
          const format = tool.output?.toLowerCase();
          const ext = format === "json" || format === "csv" ? format : "txt";
          download((workflow ?? tool.id)+"."+ext,new Blob([outputText],{ type:ext === "json" ? "application/json" : ext === "csv" ? "text/csv;charset=utf-8" : "text/plain;charset=utf-8" }));
        }}><Download size={16}/> Download result</button>}
        <p role="status" className={status ? "small muted" : "sr-only"}>{status}</p>
      </div>
    </section>
  </div>;
}


function Preview({blob}:{blob:Blob}) {
  const [url,setUrl] = useState("");
  useEffect(()=>{const src=URL.createObjectURL(blob); setUrl(src); return ()=> URL.revokeObjectURL(src);},[blob]);
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img className="result-preview" src={url} alt="Generated result"/> : null;
}
