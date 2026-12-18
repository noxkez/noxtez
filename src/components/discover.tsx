"use client";
import { DropScene } from "./drop-scene";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clipboard,Clock3, FileUp, HardDrive, Search, ShieldCheck, Star, Trash2, UploadCloud } from "lucide-react";
import { useEffect,useRef, useState } from "react";
import { categories, getCategory, searchTools, toolPath, type Format, type Tool } from "@/lib/catalog";
import { compatibleTools, detectFile, fileSize, MAX_BATCH_BYTES, MAX_FILE_BYTES, stageFiles } from "@/lib/files";
import { usePersonal } from "@/lib/personal";
import { useCatalog } from "./catalog-context";
import { ToolIcon } from "./icons";
import { ToolCard } from "./tool-card";
import tray from "./drop-tray.module.css";

type Dropped = { file: File; format: Format | null };
export function UniversalDrop() {
  const tools = useCatalog();
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [drag,setDrag] = useState(false);
  const [items,setItems] = useState<Dropped[]>([]);
  const [busy,setBusy] = useState(false);
  const [issue,setIssue] = useState("");
  const compatible = items.filter(item => item.format);
  const batchBytes = items.reduce((sum,item) => sum + item.file.size,0);
  const matches = items.length === 1 && compatible.length === 1
    ? compatibleTools(tools,compatible[0].format!,compatible[0].file.size)
    : tools.filter(tool => tool.multiple && compatible.length === items.length && compatible.length >= 2 && compatible.length <= (tool.maxFiles ?? 1)
      && batchBytes <= (tool.maxInputBatchBytes ?? MAX_BATCH_BYTES) && compatible.every(item => tool.formats?.includes(item.format!) && item.file.size <= tool.maxBytes));
  if(items.length===1){
    const f=items[0].file;
    if(f.size>0&&f.size<=MAX_FILE_BYTES){
      const media=f.type.startsWith("audio/")?"audio-":f.type.startsWith("video/")?"video-frame":/\.zip$/i.test(f.name)?"zip-extract":"";
      if(media)matches.unshift(...tools.filter(t=>t.id.startsWith(media)&&["media","files"].includes(t.studio??"")));
    }
  }
  const zip=tools.find(t=>t.id==="zip-create");
  if(zip&&items.length&&items.every(({file})=>file.size>0&&file.size<=zip.maxBytes)&&batchBytes<=MAX_BATCH_BYTES)matches.push(zip);
  if (items.length > 1 && compatible.every(item => item.format === "CSV")) {
    const append = matches.findIndex(tool => tool.id === "csv-append");
    if (append > 0) matches.unshift(...matches.splice(append,1));
  }
  function handleText(text:string){
    if(!text.trim())return setIssue("The clipboard contains no text or files.");
    let ext="txt";
    if(/^#?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(text.trim())&&tools.some(t=>t.id==="hex-color-picker")){
      stageFiles("hex-color-picker",[new File([text.trim()],"color.txt",{type:"text/plain"})]);router.push("/tools/hex-color-picker");return;
    }
    if(/^[\[{]/.test(text.trim())){try{JSON.parse(text);ext="json";}catch{ext="txt";}}
    else if(/^[^\n]*,.*\r?\n[^\n]*,/.test(text))ext="csv";
    void add([new File([text],"clipboard."+ext,{type:"text/plain"})]);
  }
  useEffect(()=>{
    function pasted(e:ClipboardEvent){
      if(!e.clipboardData || document.querySelector("dialog[open]") || (e.target instanceof Element && e.target.closest("input,textarea,[contenteditable]")))return;
      e.preventDefault();
      if(e.clipboardData.files.length)void add(e.clipboardData.files);else handleText(e.clipboardData.getData("text/plain"));
    }
    window.addEventListener("paste",pasted);return ()=>window.removeEventListener("paste",pasted);
  });
  async function paste(){
    setIssue("");
    try{
      if(!navigator.clipboard.read)return handleText(await navigator.clipboard.readText());
      const clips=await navigator.clipboard.read();
      for(const clip of clips){
        const type=clip.types.find(t=>["image/png","image/jpeg","image/webp","application/pdf"].includes(t));
        if(type){const blob=await clip.getType(type);return void add([new File([blob],"clipboard."+type.split("/")[1],{type})]);}
        if(clip.types.includes("text/plain"))return handleText(await (await clip.getType("text/plain")).text());
      }
      setIssue("Copy some text or an image first.");
    }catch{setIssue("Clipboard access is unavailable. Use Ctrl+V or Command+V, or choose a file.");}
  }
  async function add(files: FileList | File[]) {
    const selected = Array.from(files);
    setIssue(selected.length + items.length > 12 ? "The file tray holds up to 12 files." : "");
    setBusy(true);
    try {
      const inspected = await Promise.all(selected.slice(0,12).map(async file => {
        try { return { file, format: await detectFile(file) }; }
        catch { return { file, format:null }; }
      }));
      setItems(previous => [...previous,...inspected].slice(0,12));
    } finally { setBusy(false); }
  }
  return <section className={"launchpad " + (drag ? "is-dragging" : "")} onDragOver={event => { event.preventDefault(); setDrag(true); }} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDrag(false); }} onDrop={event => { event.preventDefault(); setDrag(false); void add(event.dataTransfer.files); }} aria-labelledby="file-drop-title">
    <input ref={fileInput} type="file" multiple hidden aria-label="Choose files" onChange={event => { if (event.target.files) void add(event.target.files); event.target.value = ""; }}/>
    {items.length === 0 ? <><div className="launch-copy"><span className="launch-label"><span/>{tools.length} tools</span>
      <h1 id="file-drop-title">Your everyday <span>digital toolkit.</span></h1>
      <p>Drop a file or paste something here to find the right tool.</p>
      <div className="hero-actions"><button className="button button-primary" onClick={() => fileInput.current?.click()} disabled={busy}><UploadCloud size={19}/>{busy ? "Checking files…" : "Choose files"}</button>
      <button className="button button-outline" type="button" disabled={busy} onClick={()=>void paste()}><Clipboard size={16}/>Paste</button></div>
      <small><ShieldCheck size={15}/> Your files stay on this device</small>
    </div><DropScene/></> : <div className="drop-filled"><div className="split-line"><h2 id="file-drop-title">Your files</h2><button className="icon-button" aria-label="Add more files" onClick={() => fileInput.current?.click()} disabled={busy}><FileUp size={19}/></button></div><ul className={"file-list " + tray.files} aria-label="Files in the tray">{items.map(({file,format},index) => <li key={file.name + index}><span><b>{file.name}</b><small>{file.size > MAX_FILE_BYTES ? "Over 25 MB" : !file.size ? "Empty file" : format ? format + " · " + fileSize(file.size) : "File"}</small></span><button type="button" className={tray.remove} aria-label={"Remove " + file.name} onClick={() => setItems(items.filter((_,i) => index !== i))}><Trash2 size={21} aria-hidden="true"/></button></li>)}</ul>
      <div className="processor-actions"><button className="button button-outline action-small" type="button" onClick={()=>{setItems([]);setIssue("");}}>Clear tray</button><button className="button button-outline action-small" type="button" onClick={()=>void paste()}>Paste more</button></div>
      {matches.length > 0 ? <div className="drop-matches">{matches.map(tool => <button className={"button match-action tone-"+getCategory(tool.category)!.color} key={tool.id} onClick={() => { stageFiles(tool.id,items.map(item => item.file)); router.push(toolPath(tool.id)); }}><ToolIcon name={tool.icon??getCategory(tool.category)!.icon} size={19}/>{tool.title}</button>)}</div> : <p className="muted small">Choose a supported file or a compatible batch.</p>}
    </div>}
    {issue && <p role="alert" className="small danger">{issue}</p>}

  </section>;
}

export function PersonalSection({ full = false }: { full?: boolean }) {
  const tools = useCatalog();
  const { favorite,recent } = usePersonal();
  if (!full && !tools.some(tool => recent.includes(tool.id) || favorite.includes(tool.id))) return null;
  return <div className={full ? "personal-list full" : "personal-list"}>
    {[{ name:"Saved tools", ids:favorite, icon:Star, empty:"Star a tool to save it here." },{ name:"Recently used", ids:recent, icon:Clock3, empty:"Tools you run appear here." }].map(({name,ids,icon:Icon,empty}) => {
      const list = ids.flatMap(id => tools.find(tool => tool.id === id) ?? []);
      if (!full && !list.length) return null;
      return <section className="personal-box" key={name}><h2><Icon size={18}/>{name}</h2>
        {list.length ? <div className="personal-items">{list.slice(0,full ? 100 : 4).map(tool => <Link key={tool.id} href={toolPath(tool.id)}><ToolIcon name={tool.icon ?? "grid"} size={17}/><span>{tool.title}</span></Link>)}</div> : <p className="muted">{empty}</p>}
      </section>;
    })}
  </div>;
}

export function ToolDirectory({ initial = "" }: { initial?: string }) {
  const tools = useCatalog();
  const [category,setCategory] = useState(initial);
  const [filter,setFilter] = useState("");
  const scoped = category ? tools.filter(tool => tool.category === category) : tools;
  const results = searchTools(filter,scoped,scoped.length);
  return <><div className="directory-controls">
    <label className="inline-search"><Search size={18}/><input value={filter} onChange={event => {setFilter(event.target.value)}} placeholder="Search the catalog" aria-label="Search the catalog"/></label>
    {!initial && <label className="category-select"><span className="sr-only">Category</span><select value={category} onChange={event => {setCategory(event.target.value)}}><option value="">All categories</option>{categories.filter(item => tools.some(tool => tool.category === item.id)).map(item => <option key={item.id} value={item.id}>{getCategory(item.id)?.name}</option>)}</select></label>}
    </div><p className="result-count" aria-live="polite">{results.length} {results.length === 1 ? "tool" : "tools"} <HardDrive size={14}/> Browser processing</p>
    <div className="tool-grid">{results.map(tool => <ToolCard key={tool.id} tool={tool}/>)}</div>
    {results.length === 0 && <div className="empty-box"><Search size={24}/><p>No matching tools.</p><button className="button button-outline" onClick={() => { setFilter(""); setCategory(initial); }}>Clear filters</button></div>}
  </>;
}

export function CategoryGrid() {
  const tools = useCatalog();
  return <div className="category-grid">{categories.map(category => {
    const count = tools.filter(tool => tool.category === category.id).length;
    if (!count) return null;
    return <Link prefetch={false} className="category-card" href={"/categories/" + category.id} key={category.id}><span className={"tool-icon tone-" + category.color}><ToolIcon name={category.icon} size={19}/></span><span><b>{category.name}</b><small>{count} {count === 1 ? "tool" : "tools"}</small></span></Link>;
  })}</div>;
}

