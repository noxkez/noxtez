"use client";
import { DropScene } from "./drop-scene";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clipboard,Clock3, FileUp, HardDrive, Search, ShieldCheck, Star, UploadCloud, X } from "lucide-react";
import { useEffect,useMemo,useRef, useState } from "react";
import { categories, getCategory, searchTools, toolPath, type Format, type Tool } from "@/lib/catalog";
import { compatibleTools, detectFile, fileSize, MAX_BATCH_BYTES, MAX_FILE_BYTES, stageFiles } from "@/lib/files";
import { usePersonal } from "@/lib/personal";
import { useCatalog } from "./catalog-context";
import { ToolIcon } from "./icons";
import { ToolCard } from "./tool-card";
import directory from "./tool-directory.module.css";

type Dropped = { file: File; format: Format | null };
export function UniversalDrop() {
  const tools = useCatalog();
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [drag,setDrag] = useState(false);
  const [items,setItems] = useState<Dropped[]>([]);
  const [busy,setBusy] = useState(false);
  const [showAllMatches,setShowAllMatches] = useState(false);
  const [issue,setIssue] = useState("");
  const compatible = items.filter(item => item.format);
  const batchBytes = items.reduce((sum,item)=> sum+item.file.size,0);
  let matches = items.length === 1 && compatible.length === 1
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
  const candidates = items.map(item => item.format);
  const isImage = candidates.length > 0 && candidates.every(format => format === "PNG" || format === "JPEG" || format === "WebP");
  const isPdf = candidates.length > 0 && candidates.every(format => format === "PDF");
  const isCsv = candidates.length > 0 && candidates.every(format => format === "CSV");
  const preferred = isPdf ? (items.length > 1 ? ["pdf-merge"] : ["pdf-editor","pdf-reader","pdf-info","pdf-compress","pdf-split"])
    : isCsv ? (items.length > 1 ? ["csv-append"] : ["csv-studio","csv-to-json","csv-dedupe","csv-reshape","csv-split","csv-summary"])
    : isImage ? ["photo-editor","image-convert","image-compress","image-resize","image-crop","strip-metadata"] : [];
  const rank = (id:string) => preferred.includes(id) ? preferred.indexOf(id) : preferred.length;
  matches = Array.from(new Map(matches.filter(tool => tool.id !== "csv-reconciliation" && !(items.length === 1 && tool.id === "pdf-merge")).map(tool => [tool.id,tool])).values())
    .sort((a,b) => rank(a.id) - rank(b.id));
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
    setShowAllMatches(false);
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
    {items.length === 0 ? <><div className="launch-copy"><div className="mobile-file-mark" aria-hidden="true"><FileUp size={24}/></div><span className="launch-label"><span/>{tools.length} tools</span>
      <h1 id="file-drop-title"><span className="desktop-drop-title">Your everyday <em>digital toolkit.</em></span><span className="mobile-drop-title">Find the right tool for your file</span></h1>
      <p>Drop a file or paste something here to find the right tool.</p>
      <div className="hero-actions"><button className="button button-primary" onClick={() => fileInput.current?.click()} disabled={busy}><UploadCloud size={19}/>{busy ? "Checking files…" : "Choose files"}</button>
      <button className="button button-outline" type="button" disabled={busy} onClick={()=>void paste()}><Clipboard size={16}/>Paste</button></div>
      <small><ShieldCheck size={15}/> Your files stay on this device</small>
      <Link href="/tools" className="file-browse-tools">Browse all tools</Link>
    </div><DropScene/></> : <div className="drop-filled"><div className="split-line"><h2 id="file-drop-title">Your files</h2><button className="icon-button" aria-label="Add more files" onClick={() => fileInput.current?.click()} disabled={busy}><FileUp size={19}/></button></div><ul className="file-list">{items.map(({file,format},index) => <li key={file.name + index}><span><b>{file.name}</b><small>{file.size > MAX_FILE_BYTES ? "Over 25 MB" : !file.size ? "Empty file" : format ? format + " · " + fileSize(file.size) : "Unrecognized format · " + fileSize(file.size)}</small></span><button className="icon-button" aria-label={"Remove " + file.name} onClick={() => {setItems(items.filter((_,i) => index !== i));setShowAllMatches(false);}}><X size={16}/></button></li>)}</ul>
      <div className="processor-actions"><button className="button button-outline action-small" type="button" disabled={busy} onClick={()=>{setItems([]);setIssue("");setShowAllMatches(false);}}>Clear tray</button><button className="button button-outline action-small" type="button" disabled={busy} onClick={()=>void paste()}>Paste more</button></div>
      {matches.length > 0 ? <><h3 className="drop-recommendation-title">Suggested tools <span>· {matches.length}</span></h3><div id="file-tool-matches" className={"drop-matches"+(showAllMatches?" is-expanded":"")}>{matches.map(tool => <button className={"button match-action tone-"+getCategory(tool.category)!.color} key={tool.id} onClick={() => { stageFiles(tool.id,items.map(item => item.file)); router.push(toolPath(tool.id)); }}><ToolIcon name={tool.icon??getCategory(tool.category)!.icon} size={19}/>{tool.title}</button>)}</div>{matches.length > 6 && <button type="button" className="button button-outline more-file-tools" aria-expanded={showAllMatches} aria-controls="file-tool-matches" onClick={()=>setShowAllMatches(open=>!open)}>{showAllMatches ? "Show fewer" : "Show all "+matches.length+" tools"}</button>}</> : <p className="muted small">No compatible tools for this selection. Try one PDF, image, or CSV.</p>}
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

const DIRECTORY_PAGE_SIZE = 24;

export function ToolDirectory({ initial = "" }: { initial?: string }) {
  const tools = useCatalog();
  const [category,setCategory] = useState(initial);
  const [filter,setFilter] = useState("");
  const [visibleCount,setVisibleCount] = useState(DIRECTORY_PAGE_SIZE);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const focusNext = useRef<number | null>(null);
  const activeCategory = initial || category;
  const browsingCategories = !activeCategory && !filter.trim();
  const groups = useMemo(() => {
    const seen = new Set<string>();
    const unique: Tool[] = [];
    const byCategory = new Map<string,Tool[]>();
    for (const tool of tools) {
      if (seen.has(tool.id)) continue;
      seen.add(tool.id);
      unique.push(tool);
      const list = byCategory.get(tool.category);
      if (list) list.push(tool);
      else byCategory.set(tool.category,[tool]);
    }
    return {unique,byCategory};
  },[tools]);
  const scoped = activeCategory ? groups.byCategory.get(activeCategory) ?? [] : groups.unique;
  const results = useMemo(() => searchTools(filter,scoped,scoped.length),[filter,scoped]);
  const available = categories.filter(item => groups.byCategory.has(item.id));
  const categoryName = getCategory(activeCategory)?.name;
  useEffect(() => {
    if (focusNext.current === null) return;
    list.current?.children[focusNext.current]?.querySelector("a")?.focus();
    focusNext.current = null;
  },[visibleCount]);
  function changeFilter(value:string) {
    setFilter(value);
    setVisibleCount(DIRECTORY_PAGE_SIZE);
  }
  function clearFilters() {
    changeFilter("");
    setCategory(initial);
    input.current?.focus();
  }
  return <div className={directory.directory}>
    <div className={directory.controls}>
      <label className="inline-search"><Search size={18} aria-hidden="true"/><input ref={input} type="text" inputMode="search" value={filter} onChange={event => changeFilter(event.target.value)} placeholder="Try “merge PDF” or “time zone”" aria-label="Search the catalog"/></label>
      {!initial && <label className="category-select"><span className="sr-only">Category</span><select value={category} onChange={event => {setCategory(event.target.value);setVisibleCount(DIRECTORY_PAGE_SIZE);}}><option value="">All categories</option>{available.map(item => <option key={item.id} value={item.id}>{item.name} ({groups.byCategory.get(item.id)!.length})</option>)}</select></label>}
    </div>
    {browsingCategories && available.length > 0 && <section aria-labelledby="directory-categories">
      <div className={directory.sectionHeading}><h2 id="directory-categories">Browse by category</h2><p>{available.length} categories</p></div>
      <ul className={directory.categories}>{available.map(item => {
        const count = groups.byCategory.get(item.id)!.length;
        return <li key={item.id}><Link prefetch={false} href={"/categories/"+item.id} className={directory.category}><span className={"tool-icon tone-"+item.color}><ToolIcon name={item.icon} size={17}/></span><span><b>{item.name}</b><small>{count} {count === 1 ? "tool" : "tools"}</small></span></Link></li>;
      })}</ul>
    </section>}
    <section aria-labelledby="directory-results">
      <div className={directory.sectionHeading}><h2 id="directory-results">{filter.trim() ? "Search results" : categoryName ?? "Tool catalog"}</h2>{!initial && activeCategory && <button className="button button-outline action-small" type="button" onClick={() => {setCategory("");setVisibleCount(DIRECTORY_PAGE_SIZE);}}>All categories</button>}</div>
      <p className="result-count" aria-live="polite">{results.length === 0 ? "0 tools" : results.length > visibleCount ? Math.min(visibleCount,results.length)+" of "+results.length+" tools" : results.length+(results.length === 1 ? " tool" : " tools")}<span className={directory.processing}><HardDrive size={14} aria-hidden="true"/> Browser processing</span></p>
      {results.length > 0 ? <><ul ref={list} className={directory.results} id="directory-tool-list">{results.slice(0,visibleCount).map(tool => <li key={tool.id}><ToolCard tool={tool}/></li>)}</ul>
      {results.length > DIRECTORY_PAGE_SIZE && <div className={directory.more}><button type="button" className="button button-outline" aria-controls="directory-tool-list" aria-disabled={visibleCount >= results.length} onClick={() => {if (visibleCount < results.length) { focusNext.current = visibleCount; setVisibleCount(Math.min(visibleCount+DIRECTORY_PAGE_SIZE,results.length)); }}}>{visibleCount >= results.length ? "All tools shown" : "Show "+Math.min(DIRECTORY_PAGE_SIZE,results.length-visibleCount)+" more tools"}</button></div>}</>
      : <div className="empty-box"><Search size={24} aria-hidden="true"/><p>{filter.trim() ? "No tools match your search." : "No tools available."}</p>{(filter || (!initial && category)) && <><p className="muted">Try a shorter search or clear the filters.</p><button className="button button-outline" onClick={clearFilters}>Clear filters</button></>}</div>}
    </section>
  </div>;
}

export function CategoryGrid() {
  const tools = useCatalog();
  return <div className="category-grid">{categories.map(category => {
    const count = tools.filter(tool => tool.category === category.id).length;
    if (!count) return null;
    return <Link prefetch={false} className="category-card" href={"/categories/" + category.id} key={category.id}><span className={"tool-icon tone-" + category.color}><ToolIcon name={category.icon} size={19}/></span><span><b>{category.name}</b><small>{count} {count === 1 ? "tool" : "tools"}</small></span></Link>;
  })}</div>;
}

