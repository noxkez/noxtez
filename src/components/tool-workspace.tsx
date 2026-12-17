"use client";

import { ArrowDown, ArrowUp, Clipboard, Download, FileUp, Play, Star, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Tool } from "@/lib/catalog";
import { acceptFor, fileSize, takeFiles, validateFiles } from "@/lib/files";
import {rememberFiles} from "@/lib/local-files";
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
  const [output,setOutput] = useState<ToolOutput | null>(null);
  const [error,setError] = useState("");
  const [status,setStatus] = useState("");
  const [busy,setBusy] = useState(false);
  const active = useRef<{ worker:Worker; timer: ReturnType<typeof setTimeout> } | null>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const generation = useRef(0);
  const queueFiles = useRef<File[]>([]);
  const fileQueue = useRef(Promise.resolve());
  const [reading,setReading] = useState(false);
  const locked = reading || busy;
  const outputText = output?.text?.length ? output.text : output?.rows?.length ? output.rows.map(row => Object.values(row).join("\t")).join("\n") : output?.text;

  function cleanup() {
    if (!active.current) return;
    active.current.worker.terminate();
    clearTimeout(active.current.timer);
    active.current = null;
  }

  useEffect(() => {
    const staged = takeFiles(tool.id);
    if (staged.length) addFiles(staged);
    return cleanup;
  },[tool.id]);

  function resetOutput() { setError(""); setStatus(""); setOutput(null); }
  function addFiles(incoming: FileList | File[]) {
    if (busy || !incoming.length) return;
    const selected = Array.from(incoming);
    const current = ++generation.current;
    setReading(true);
    resetOutput();
    fileQueue.current = fileQueue.current.then(async () => {
      try {
        await validateFiles(tool, selected);
        if (tool.input === "text") {
          const value = new TextDecoder("utf-8",{fatal:true}).decode(await selected[0].arrayBuffer());
          if (current === generation.current) setText(value);
        } else {
          const next = tool.multiple ? [...queueFiles.current,...selected] : selected;
          if (tool.multiple) await validateFiles(tool,next);
          queueFiles.current = next;
          setFiles(next);
        }
      } catch (issue) {
        setError(issue instanceof Error ? issue.message : "Unable to read the selected files.");
      } finally {
        if (current === generation.current) setReading(false);
      }
    });
  }
  function reorder(index: number, delta: number) {
    resetOutput();
    const next = [...files];
    [next[index],next[index+delta]] = [next[index+delta],next[index]];
    queueFiles.current = next;
    setFiles(next);
  }
  function start() {
    if (locked) return;
    resetOutput(); cleanup(); setBusy(true);
    try {
      const worker = new Worker(new URL("../engine/tool.worker.ts",import.meta.url),{ type:"module" });
      const finish = (issue?: string, result?: ToolOutput) => {
        cleanup(); setBusy(false);
        if (issue) setError(issue);
        else if (result) { setOutput(result); setStatus("Processing complete."); recordRecent(tool.id);rememberFiles(files,tool.id); }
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
  return <div className="processor common-tool-workspace">
    <section className="panel processor-input" aria-labelledby="input-heading">
      <div className="panel-header"><h2 id="input-heading">Input</h2>{!tool.input && tool.fields?.length && <button className="button button-outline action-small" type="button" disabled={locked} onClick={()=>{setValues(Object.fromEntries(tool.fields!.map(f=>[f.key,f.default])));resetOutput();}}>Reset examples</button>}{tool.input === "text" && tool.sample && <button className="button button-outline action-small" type="button" disabled={locked} onClick={() => { generation.current++; resetOutput(); setText(tool.sample!); }}>Use sample</button>}</div>
      <form className="processor-form" onSubmit={event => { event.preventDefault(); start(); }}>
        {(tool.input === "file" || (tool.input === "text" && tool.formats)) && <input ref={fileInput} hidden type="file" aria-label="Open local file" accept={acceptFor(tool.formats)} multiple={tool.multiple} onChange={event => { if (event.target.files) void addFiles(event.target.files); event.target.value = ""; }}/>}
        {tool.input === "text" && <label className="field"><span>Source text</span><textarea rows={5} value={text} aria-label="Source text" placeholder="Paste or type your input…" maxLength={tool.maxBytes} disabled={locked} onChange={event => { generation.current++; setText(event.target.value); resetOutput(); }}/></label>}
        {tool.input === "text" && tool.formats && <button className="button button-outline action-small" type="button" disabled={locked} onClick={() => fileInput.current?.click()}><FileUp size={16}/> Open a local file</button>}
        {tool.input === "file" && <div className="tool-drop" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); void addFiles(event.dataTransfer.files); }}>
          <FileUp size={25}/><button type="button" className="button button-primary" disabled={locked} onClick={() => fileInput.current?.click()}>{reading ? "Checking files…" : tool.multiple && files.length ? "Add more files" : tool.multiple ? "Choose files" : "Choose a file"}</button>
          <small>{tool.formats?.join(", ") ?? "Any format"} · Up to {fileSize(tool.maxBytes)} each</small>
          {tool.multiple && <small role="status">{files.length} of {tool.maxFiles} selected · 70 MB total limit</small>}
        </div>}
        {files.length > 0 && <ol className="processor-files file-list">{files.map((file,index) => <li key={file.name+index}>
          <span><b>{file.name}</b><small>{fileSize(file.size)}</small></span><div className="file-actions">
          {tool.multiple && <><button type="button" className="icon-button" aria-label={"Move " + file.name + " up"} disabled={locked || index === 0} onClick={() => reorder(index,-1)}><ArrowUp size={16}/></button><button type="button" className="icon-button" aria-label={"Move " + file.name + " down"} disabled={locked || index === files.length-1} onClick={() => reorder(index,1)}><ArrowDown size={16}/></button></>}
          <button type="button" className="icon-button" aria-label={"Remove " + file.name} disabled={locked} onClick={() => { resetOutput(); queueFiles.current = files.filter((_,i) => i !== index); setFiles(queueFiles.current); }}><X size={16}/></button></div>
        </li>)}</ol>}
        {tool.fields && <div className="field-grid">{tool.fields.map(field => <label className={field.type==="json" ? "field full-row" : "field"} key={field.key}><span>{field.label}</span>
          {field.choices ? <select disabled={locked} value={values[field.key]} onChange={event => { setValues({ ...values,[field.key]:event.target.value }); resetOutput(); }}>{field.choices.map(choice => <option key={choice}>{choice}</option>)}</select> : field.type==="json" ? <textarea rows={3} maxLength={3000} value={values[field.key]} disabled={locked} onChange={event => { setValues({...values,[field.key]:event.target.value}); resetOutput(); }}/> : <input maxLength={3000} step="any" type={field.type} value={values[field.key]} disabled={locked} onChange={event => { setValues({ ...values,[field.key]:event.target.value }); resetOutput(); }}/>}
        </label>)}</div>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="processor-actions"><button className="button button-primary" type="submit" disabled={locked}><Play size={16}/>{busy ? "Processing…" : "Run tool"}</button>{busy && <button className="button button-outline" type="button" onClick={() => { cleanup(); setBusy(false); setStatus("Processing stopped."); }}>Stop</button>}{output && <button className="button button-outline result-jump" type="button" onClick={() => resultHeading.current?.focus()}>Go to result</button>}</div>
      </form>
    </section>
    <section className="panel processor-output" aria-labelledby="output-heading">
      <div className="panel-header"><h2 id="output-heading" ref={resultHeading} tabIndex={-1}>Result</h2>{outputText !== undefined && <button className="button button-outline action-small" onClick={() => void copy()}><Clipboard size={16}/> Copy</button>}</div>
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
