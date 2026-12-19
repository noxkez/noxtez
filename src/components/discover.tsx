"use client";
import { DropScene } from "./drop-scene";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Clipboard,Clock3, FileUp, HardDrive, Search, ShieldCheck, Star, Trash2, UploadCloud, Workflow } from "lucide-react";
import { useEffect,useMemo,useId,useRef, useState } from "react";
import { navigationCategories, orderToolsForNavigation, getCategory, searchTools, toolPath, type Tool } from "@/lib/catalog";
import { inspectFile, fileSize, MAX_BATCH_BYTES, stageFiles, supportsInspectedFile, type FileInspection } from "@/lib/files";
import { usePersonal } from "@/lib/personal";
import { useCatalog } from "./catalog-context";
import { ToolIcon } from "./icons";
import { ToolCard } from "./tool-card";
import tray from "./drop-tray.module.css";
import { TrayFilePreview, trayFileDetails } from "./tray-file-preview";

const workbenchFormats = new Set(["CSV", "JSON", "PDF", "PNG", "JPEG", "WebP"]);
type Dropped = { file: File; inspected: FileInspection };
const requireTwo = new Set(["pdf-merge","csv-append"]);
const priority = ["csv-studio","csv-delimiters","csv-append","xlsx-to-csv","docx-text-extractor","html-format","pdf-editor","pdf-reader","pdf-merge","photo-editor","image-convert","audio-trim","video-clip","video-frame","zip-extract"];
const score=(tool:Tool)=>{const rank=priority.indexOf(tool.id);return rank<0?priority.length:rank;};
function individualTools(tools:Tool[],item:Dropped){
  return tools.filter(tool=>!requireTwo.has(tool.id)&&supportsInspectedFile(tool,item.file,item.inspected)).sort((a,b)=>score(a)-score(b));
}
function batchTools(tools:Tool[],items:Dropped[]){
  return tools.flatMap(tool=>{
    if(!tool.multiple||!tool.formats)return [];
    const accepted=items.filter(item=>supportsInspectedFile(tool,item.file,item.inspected));
    const sets=tool.id==="csv-append"?[",",";","\t","|"].map(delimiter=>accepted.filter(item=>item.inspected.delimiter===delimiter)):[accepted];
    return sets.filter(set=>set.length>=2&&set.length<=(tool.maxFiles??1)&&set.reduce((n,item)=>n+item.file.size,0)<=(tool.maxInputBatchBytes??MAX_BATCH_BYTES))
      .map(set=>({tool,files:set.map(item=>item.file)}));
  }).sort((a,b)=>score(a.tool)-score(b.tool));
}
export function UniversalDrop() {
  const tools = useCatalog();
  const router = useRouter();
  const trayId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [drag,setDrag] = useState(false);
  const [items,setItems] = useState<Dropped[]>([]);
  const [busy,setBusy] = useState(false);
  const [issue,setIssue] = useState("");
  const batchMatches=items.length>1?batchTools(tools,items):[];
  const perFile=items.map(item=>individualTools(tools,item));
  const archive=tools.find(tool=>tool.id==="zip-create");
  const canArchive=archive&&items.length>0&&items.length<=(archive.maxFiles??1)
    &&items.every(({file})=>file.size>0&&file.size<=archive.maxBytes)
    &&items.reduce((n,item)=>n+item.file.size,0)<=(archive.maxInputBatchBytes??MAX_BATCH_BYTES);
  function action(tool:Tool,files:File[],caption=tool.title,key=tool.id,group="batch"){
    const category=getCategory(tool.category);
    const descriptionId = trayId+"-"+group+"-"+key+"-description";
    return <button type="button" className={"button match-action "+tray.action+" tone-"+category?.color} key={key} aria-label={caption} aria-describedby={descriptionId}
      onClick={()=>{stageFiles(tool.id,files);router.push(toolPath(tool.id));}}>
      <span className={tray.actionIcon} aria-hidden="true"><ToolIcon name={tool.icon??category?.icon??"grid"} size={19}/></span>
      <span className={tray.actionCopy}><strong>{caption}</strong><span id={descriptionId}>{tool.description}</span></span><ChevronRight className={tray.actionArrow} size={16} aria-hidden="true"/></button>;
  }
  function noTools(item:Dropped) {
    const {format,issue}=item.inspected;
    if(issue)return "No processing tools for this file.";
    const candidates=tools.filter(tool=>!requireTwo.has(tool.id)&&format&&tool.formats?.includes(format));
    if(candidates.length&&candidates.every(tool=>item.file.size>tool.maxBytes))
      return "This file exceeds the available tool limit ("+fileSize(Math.max(...candidates.map(tool=>tool.maxBytes)))+").";
    return format?"No enabled tool can process this file.":"No compatible tool.";
  }
  function handleText(text:string){
    if(!text.trim())return setIssue("The clipboard contains no text or files.");
    let ext="txt";
    if(/^#?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(text.trim())&&tools.some(t=>t.id==="hex-color-picker")){
      stageFiles("hex-color-picker",[new File([text.trim()],"color.txt",{type:"text/plain"})]);router.push("/tools/hex-color-picker");return;
    }
    if(/^[\[{]/.test(text.trim())){try{JSON.parse(text);ext="json";}catch{ext="txt";}}
    else if(/^\s*(?:<!doctype\s+html|<[a-z][\w-]*[\s>])/i.test(text))ext="html";
    else if(/^[^\n]*[,;\t].*\r?\n[^\n]*[,;\t]/.test(text))ext="csv";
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
      const inspected = await Promise.all(selected.slice(0,12).map(async file=>({file,inspected:await inspectFile(file)})));
      setItems(previous => [...previous,...inspected].slice(0,12));
    } finally { setBusy(false); }
  }
  return <section data-support-busy={drag||busy||items.length>0 ? "" : undefined} className={"launchpad " + (drag ? "is-dragging" : "")} onDragOver={event => { event.preventDefault(); setDrag(true); }} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDrag(false); }} onDrop={event => { event.preventDefault(); setDrag(false); void add(event.dataTransfer.files); }} aria-labelledby="file-drop-title">
    <input ref={fileInput} type="file" multiple hidden aria-label="Choose files" onChange={event => { if (event.target.files) void add(event.target.files); event.target.value = ""; }}/>
    {items.length === 0 ? <><div className="launch-copy"><span className="launch-label"><span/>{tools.length} tools</span>
      <h1 id="file-drop-title">Your everyday <span>digital toolkit.</span></h1>
      <p>Drop a file or paste something here to find the right tool.</p>
      <div className="hero-actions"><button className="button button-primary" onClick={() => fileInput.current?.click()} disabled={busy}><UploadCloud size={19}/>{busy ? "Checking files…" : "Choose files"}</button>
      <button className="button button-outline" type="button" disabled={busy} onClick={()=>void paste()}><Clipboard size={16}/>Paste</button></div>
      <Link className={"button button-outline "+tray.workbenchEntry} href="/workbench"><Workflow size={16} aria-hidden="true"/>Workbench</Link>
      <small><ShieldCheck size={15}/> Your files stay on this device</small>
    </div><DropScene/></> : <div className={"drop-filled "+tray.shell}>
      <div className={tray.layout}>
        <section className={tray.details} aria-label="File details">
          <div className={tray.header}>
            <div><span className={tray.eyebrow}>{items.length===1&&items[0].inspected.format&&!items[0].inspected.issue?items[0].inspected.format+" detected":"File tray"}</span><h2 id="file-drop-title">Your files</h2></div>
            <button className={"icon-button "+tray.add} type="button" aria-label="Add more files" onClick={() => fileInput.current?.click()} disabled={busy}><FileUp size={19} aria-hidden="true"/></button>
          </div>
          {items.length===1&&<div className={tray.previewPlate}><TrayFilePreview file={items[0].file} inspected={items[0].inspected}/></div>}
          <ul className={"file-list "+tray.files} aria-label="Files in the tray">
            {items.map(({file,inspected},index) => <li key={file.name + index}>
              <span><b>{file.name}</b><small>{trayFileDetails(file,inspected)}</small></span>
              <button className={tray.remove} type="button" aria-label={"Remove " + file.name} onClick={() => setItems(current=>current.filter((_,i) => index !== i))}><Trash2 size={21} aria-hidden="true"/></button>
            </li>)}
          </ul>
          <p className={tray.privacy}><ShieldCheck size={15} aria-hidden="true"/> Files stay on this device</p>
          <div className={tray.controls}>
            <button className="button button-outline action-small" type="button" onClick={()=>{setItems([]);setIssue("");}} disabled={busy}>Clear tray</button>
            <button className="button button-outline action-small" type="button" onClick={()=>void paste()} disabled={busy}>Paste more</button>
          </div>
        </section>
        <section className={tray.routes} aria-labelledby="tray-open-with">
          <div className={tray.routeHeader}><h3 id="tray-open-with">Open with</h3><p>Choose what to do with your {items.length===1?"file":"files"}.</p></div>
          {batchMatches.length>0&&<div className={"drop-batch-tools "+tray.suggestions} role="group" aria-label="Batch tools"><h4>Batch tools</h4><div className="drop-matches">
            {batchMatches.map(({tool,files},index)=>action(tool,files,files.length===items.length?tool.title:tool.title+" ("+files.map(file=>file.name).join(", ")+")",tool.id+index))}
          </div></div>}
          {items.map((item,index)=>{
            const matches=perFile[index];
            return <div className={"drop-file-tools "+tray.suggestions} role="group" aria-label={"Tools for "+item.file.name} key={item.file.name+"-"+index}>
              {items.length>1&&<h4>{item.file.name}</h4>}
              {item.inspected.format&&!item.inspected.issue&&workbenchFormats.has(item.inspected.format)&&<button type="button" className={"button match-action "+tray.action+" tone-green"} aria-label="Open in Workbench" onClick={()=>{stageFiles("file-workbench",[item.file]);router.push("/workbench");}}>
                <span className={tray.actionIcon} aria-hidden="true"><Workflow size={19}/></span>
                <span className={tray.actionCopy}><strong>Open in Workbench</strong><span>Inspect, chain fixes, and export on this device.</span></span>
                <ChevronRight className={tray.actionArrow} size={16} aria-hidden="true"/>
              </button>}
              {matches.length>0?<div className="drop-matches">{matches.map(tool=>action(tool,[item.file],tool.title,tool.id,"file-"+index))}</div>:<p className={tray.noTools}>{noTools(item)}</p>}
            </div>;
          })}
          {canArchive&&archive&&<div className={"drop-archive-action "+tray.archive}><p>Only need to bundle the selected files?</p>{action(archive,items.map(item=>item.file),"Package as ZIP",archive.id,"archive")}</div>}
        </section>
      </div>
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
  const navigationOrder = useMemo(() => orderToolsForNavigation(tools),[tools]);
  const results = category || filter.trim() ? searchTools(filter,scoped,scoped.length) : navigationOrder;
  return <><div className="directory-controls">
    <label className="inline-search"><Search size={18}/><input value={filter} onChange={event => {setFilter(event.target.value)}} placeholder="Search the catalog" aria-label="Search the catalog"/></label>
    {!initial && <label className="category-select"><span className="sr-only">Category</span><select value={category} onChange={event => {setCategory(event.target.value)}}><option value="">All categories</option>{navigationCategories.filter(item => tools.some(tool => tool.category === item.id)).map(item => <option key={item.id} value={item.id}>{getCategory(item.id)?.name}</option>)}</select></label>}
    </div><p className="result-count" aria-live="polite">{results.length} {results.length === 1 ? "tool" : "tools"} <HardDrive size={14}/> Browser processing</p>
    <div className="tool-grid">{results.map(tool => <ToolCard key={tool.id} tool={tool}/>)}</div>
    {results.length === 0 && <div className="empty-box"><Search size={24}/><p>No matching tools.</p><button className="button button-outline" onClick={() => { setFilter(""); setCategory(initial); }}>Clear filters</button></div>}
  </>;
}

export function CategoryGrid() {
  const tools = useCatalog();
  return <div className="category-grid">
    <Link className="category-card category-workbench" href="/workbench">
      <span className="tool-icon tone-green"><Workflow size={19} aria-hidden="true"/></span>
      <span><b>Workbench</b><small>Inspect, fix, and export files</small></span>
    </Link>
    {navigationCategories.map(category => {
    const count = tools.filter(tool => tool.category === category.id).length;
    if (!count) return null;
    return <Link prefetch={false} className="category-card" href={"/categories/" + category.id} key={category.id}><span className={"tool-icon tone-" + category.color}><ToolIcon name={category.icon} size={19}/></span><span><b>{category.name}</b><small>{count} {count === 1 ? "tool" : "tools"}</small></span></Link>;
  })}</div>;
}

