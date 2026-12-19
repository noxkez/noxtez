"use client";
import { DropScene } from "./drop-scene";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { ChevronRight, Clipboard,Clock3, FileUp, HardDrive, Search, ShieldCheck, Star, Trash2, UploadCloud, Workflow } from "lucide-react";
import { useEffect,useMemo,useId,useRef, useState } from "react";
import { navigationCategories, orderToolsForNavigation, getCategory, searchTools, toolPath, type Tool } from "@/lib/catalog";
import { inspectFile, fileSize, MAX_BATCH_BYTES, stageFiles, supportsInspectedFile, type FileInspection } from "@/lib/files";
import { usePersonal } from "@/lib/personal";
import { clearActiveTabFiles,readActiveTabFileDraft,saveActiveTabFiles } from "@/lib/active-tab-files";
import { homeTrayMaxBytes,homeTrayMaxFiles,readHomeTrayDraft,replaceHomeTrayDraft,type HomeTrayDraft,type HomeTrayFile } from "@/lib/home-tray-draft";
import { useCatalog } from "./catalog-context";
import { ToolIcon } from "./icons";
import { ToolCardView } from "./tool-card";
import tray from "./drop-tray.module.css";
import { TrayFilePreview, trayFileDetails } from "./tray-file-preview";

const MultipleSourcePreviews=dynamic(()=>import("./source-file-previews").then(module=>module.SourceFilePreviews));
const homeTabWorkspace="home:tray";
const workbenchFormats = new Set(["CSV", "JSON", "PDF", "PNG", "JPEG", "WebP"]);
type Dropped = HomeTrayFile & { inspected: FileInspection; transientText?:boolean };
const requireTwo = new Set(["pdf-merge","csv-append"]);
const priority = ["csv-studio","csv-delimiters","csv-append","xlsx-to-csv","docx-text-extractor","html-format","pdf-editor","pdf-reader","pdf-merge","photo-editor","image-convert","audio-trim","video-compress","video-clip","video-resize","video-extract-audio","video-mute","video-frame","video-contact-sheet","video-thumbnails","video-metadata","zip-extract"];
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
  const live = useRef<Dropped[]>([]);
  const loading = useRef<Promise<void>|null>(null);
  const restoreAllowed = useRef(true);
  const mounted = useRef(true);
  const locked = useRef(false);
  const [ready,setReady] = useState(false);
  const [saved,setSaved] = useState<HomeTrayDraft|null>(null);
  const [status,setStatus] = useState("");
  const isSaved=!!saved&&saved.files.length===items.length&&saved.files.every((item,i)=>item.id===items[i]?.id);
  const canSave=items.length>0&&items.reduce((size,item)=>size+item.file.size,0)<=homeTrayMaxBytes;
  const [busy,setBusy] = useState(false);
  const [issue,setIssue] = useState("");
  const batchMatches=items.length>1?batchTools(tools,items):[];
  const perFile=items.map(item=>individualTools(tools,item));
  const archive=tools.find(tool=>tool.id==="zip-create");
  const canArchive=archive&&items.length>0&&items.length<=(archive.maxFiles??1)
    &&items.every(({file})=>file.size>0&&file.size<=archive.maxBytes)
    &&items.reduce((n,item)=>n+item.file.size,0)<=(archive.maxInputBatchBytes??MAX_BATCH_BYTES);
  function show(next:Dropped[]){live.current=next;setItems(next);}
  async function saveTabTray(trayFiles:Dropped[]){
    const next=trayFiles.filter(item=>!item.transientText);
    try{
      if(!next.length){await clearActiveTabFiles(homeTabWorkspace);return true;}
      const saved=await saveActiveTabFiles(homeTabWorkspace,next.map(item=>item.file),JSON.stringify(next.map(item=>item.id)));
      if(saved)return true;
    }catch{/* Keep the unsaved tray usable even when browser storage is unavailable. */}
    try{await clearActiveTabFiles(homeTabWorkspace);}catch{/* The older draft may be inaccessible as well. */}
    return false;
  }
  function initialize(){
    if(!loading.current){
      const canRestore=()=>mounted.current&&restoreAllowed.current;
      const durable=readHomeTrayDraft().catch(()=>null);
      void durable.then(draft=>{if(canRestore())setSaved(draft);});
      const restore=(async()=>{
        const tab=await readActiveTabFileDraft(homeTabWorkspace).catch(()=>null);
        if(!canRestore())return;
        if(tab){
          // An empty tab snapshot is intentional: do not reopen a forgotten tray.
          if(!tab.files.length)return;
          let ids:unknown;
          try{ids=JSON.parse(tab.metadata??"null");}catch{/* No reliable saved IDs. */}
          const known=Array.isArray(ids)&&ids.length===tab.files.length&&ids.every(id=>typeof id==="string"&&id.length<=64)&&new Set(ids).size===ids.length?ids:undefined;
          const inspected=await Promise.all(tab.files.map(async (file,i)=>({id:known?.[i]??crypto.randomUUID(),file,inspected:await inspectFile(file)})));
          if(!canRestore())return;
          const current=await readActiveTabFileDraft(homeTabWorkspace);
          if(current?.revision!==tab.revision||!canRestore())return;
          show(inspected);setStatus("Restored this tab’s file tray.");
          return;
        }
        const draft=await durable;
        if(!draft||!canRestore())return;
        const inspected=await Promise.all(draft.files.map(async item=>({...item,inspected:await inspectFile(item.file)})));
        if(!canRestore())return;
        const current=await readHomeTrayDraft();
        if(current?.revision!==draft.revision||!canRestore())return;
        setSaved(draft);show(inspected);setStatus("Restored the saved tray from this browser.");
      })().catch(()=>{/* A blocked store cannot block unsaved use. */});
      let timeout:number|undefined;
      loading.current=Promise.race([restore,new Promise<void>(done=>{timeout=window.setTimeout(done,2500);})])
        .finally(()=>{
          window.clearTimeout(timeout);
          if(mounted.current)setReady(true);
        });
    }
    return loading.current;
  }
  useEffect(()=>{
    mounted.current=true;
    void initialize();
    return ()=>{mounted.current=false;};
  },[]);
  function begin(){
    if(locked.current)return false;
    locked.current=true;setBusy(true);return true;
  }
  function finish(){locked.current=false;setBusy(false);}

  async function changeSaved(next:HomeTrayFile[],revision:string|null){
    const result=await replaceHomeTrayDraft(next,revision);
    setSaved(result.draft);
    if(!result.changed)setIssue("The saved tray changed in another tab. Review it here before trying again.");
    return result.changed;
  }
  async function save(){
    if(!ready||!canSave||!begin())return;
    setIssue("");setStatus("");
    try{
      if(await changeSaved(live.current,saved?.revision??null))setStatus("Saved the current tray in this browser.");
    }catch{setIssue("This browser could not save the tray. Make space or try a smaller set of files.");}
    finally{finish();}
  }
  async function clear(forgetOnly=false){
    if(!ready||!begin())return;
    setIssue("");setStatus("");
    try{
      let durableCleared=true;
      try{if(saved)durableCleared=await changeSaved([],saved.revision);}catch{durableCleared=false;}
      const tabCleared=await saveTabTray([]);
      if(!forgetOnly)show([]);
      if(durableCleared&&tabCleared)setStatus(forgetOnly?"Saved tray forgotten.":"Tray cleared.");
      else setIssue("Could not confirm removal of all browser copies. Clear site data if an older tray remains.");
    }catch{if(!forgetOnly)show([]);setIssue("Could not confirm removal of all browser copies.");}
    finally{finish();}
  }
  async function remove(id:string){
    if(!ready||!begin())return;
    setIssue("");setStatus("");
    try{
      if(saved?.files.some(item=>item.id===id)&&!await changeSaved(saved.files.filter(item=>item.id!==id),saved.revision))return;
      const next=live.current.filter(item=>item.id!==id);
      if(!await saveTabTray(next))setIssue("This browser couldn’t update the tray for refresh. Clear site data if an older copy reappears.");
      show(next);
    }catch{setIssue("Could not remove this file from the saved tray.");}
    finally{finish();}
  }
  async function openWorkbench(item:Dropped){
    if(!begin())return;
    try{
      if(item.transientText)await clearActiveTabFiles("workbench:source");
      else await saveActiveTabFiles("workbench:source",[item.file]);
    }catch{/* The file can still open in memory when storage is unavailable. */}
    finally{
      stageFiles("file-workbench",[item.file]);router.push("/workbench");finish();
    }
  }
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
    void add([new File([text],"clipboard."+ext,{type:"text/plain"})],true);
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
    if(locked.current)return;
    restoreAllowed.current=false;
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
  async function add(files: FileList | File[],transientText=false) {
    const selected=Array.from(files);
    if(!selected.length||!begin())return;
    restoreAllowed.current=false;
    setIssue("");setStatus("");
    try{
      await initialize();
      const available=homeTrayMaxFiles-live.current.length;
      if(selected.length>available)setIssue("The file tray holds up to 12 files.");
      const inspected=await Promise.all(selected.slice(0,available).map(async file=>({id:crypto.randomUUID(),file,transientText,inspected:await inspectFile(file)})));
      const next=[...live.current,...inspected];
      if(!await saveTabTray(next))setIssue("This browser couldn’t keep these files for refresh. You can still use them in the open tray.");
      show(next);
    }catch{setIssue("Could not inspect the selected files.");}
    finally{finish();}
  }
  return <section data-support-busy={drag||busy||items.length>0 ? "" : undefined} className={"launchpad " + (drag ? "is-dragging" : "")} onDragOver={event => { event.preventDefault(); setDrag(true); }} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDrag(false); }} onDrop={event => { event.preventDefault(); setDrag(false); void add(event.dataTransfer.files); }} aria-labelledby="file-drop-title">
    <input ref={fileInput} type="file" multiple hidden aria-label="Choose files" onChange={event => { if (event.target.files) void add(event.target.files); event.target.value = ""; }}/>
    {items.length === 0 ? <><div className="launch-copy"><span className="launch-label"><span/>{tools.length} tools</span>
      <div className="launch-heading"><h1 id="file-drop-title">Your everyday <span>digital toolkit.</span></h1><DropScene decoration="mobile"/></div>
      <p>Drop a file or paste something here to find the right tool.</p>
      <p className="small">Try JPEG, PNG, WebP, PDF, CSV, XLSX, DOCX, MP4, WebM, MP3, or WAV. Audio and video decoding depends on your browser.</p>
      <div className="hero-actions"><button className="button button-primary" onClick={() => {restoreAllowed.current=false;fileInput.current?.click();}} disabled={busy||!ready}><UploadCloud size={19}/>{busy ? "Checking files…" : "Choose files"}</button>
      <button className="button button-outline" type="button" disabled={busy||!ready} onClick={()=>void paste()}><Clipboard size={16}/>Paste</button></div>
      <Link className={"button button-outline "+tray.workbenchEntry} href="/workbench"><Workflow size={16} aria-hidden="true"/>Workbench</Link>
      <small><ShieldCheck size={15}/> Your files stay on this device</small>
      {saved&&ready&&<div className={tray.controls}>
        <p role="status">A saved tray (with {saved.files.length} {saved.files.length===1?"file":"files"}) is still in this browser.</p>
        <button className="button button-outline action-small" type="button" disabled={busy} onClick={()=>void clear(true)}>Forget saved tray</button>
      </div>}
      {status&&<p role="status" className={tray.privacy}>{status}</p>}
      {issue&&<p role="alert" className="small danger">{issue}</p>}
    </div><DropScene/></> : <div className={"drop-filled "+tray.shell}>
      <div className={tray.layout}>
        <section className={tray.details} aria-label="File details">
          <div className={tray.header}>
            <div><span className={tray.eyebrow}>{items.length===1&&items[0].inspected.format&&!items[0].inspected.issue?items[0].inspected.format+" detected":"File tray"}</span><h2 id="file-drop-title">Your files</h2></div>
            <DropScene decoration="tray"/>
            <button className={"icon-button "+tray.add} type="button" aria-label="Add more files" onClick={() => fileInput.current?.click()} disabled={busy}><FileUp size={19} aria-hidden="true"/></button>
          </div>
          {items.length===1&&<div className={tray.previewPlate}><TrayFilePreview file={items[0].file} inspected={items[0].inspected}/></div>}
          {items.length>1&&<MultipleSourcePreviews files={items.map(item=>item.file)}/>}
          <ul className={"file-list "+tray.files} aria-label="Files in the tray">
            {items.map(({file,inspected},index) => <li key={items[index].id}>
              <span><b>{file.name}</b><small>{trayFileDetails(file,inspected)}</small></span>
              <button className={tray.remove} type="button" aria-label={"Remove " + file.name} disabled={busy||!ready} onClick={()=>void remove(items[index].id)}><Trash2 size={21} aria-hidden="true"/></button>
            </li>)}
          </ul>
          <p className={tray.privacy}><ShieldCheck size={15} aria-hidden="true"/> Files stay on this device</p>
          <div className={tray.controls}>
            <button className="button button-outline action-small" type="button" onClick={()=>void clear()} disabled={busy||!ready}>Clear tray</button>
            <button className="button button-outline action-small" type="button" onClick={()=>void paste()} disabled={busy}>Paste more</button>
          </div>
          {ready&&<div>
            <p className={tray.privacy}>{isSaved?"This tray is saved in this browser.":saved?"These changes aren’t in your saved browser copy.":"Optional: save this tray to reopen it in another tab."}</p>
            {!isSaved&&<button className="button button-outline action-small" type="button" disabled={busy||!canSave} onClick={()=>void save()}>{saved?"Update saved tray":"Save tray in this browser"}</button>}
            {!canSave&&<p className={tray.privacy}>The browser copy is limited to 25 MB total.</p>}
            {saved&&<button className="button button-outline action-small" type="button" disabled={busy} onClick={()=>void clear(true)}>Forget saved tray</button>}
            <p className={tray.privacy}>Files in this tray are kept locally for refresh in this tab. Pasted text is not kept automatically. Clear tray or clear site data to remove browser copies. Nothing is uploaded.</p>
          </div>}
          {status&&<p role="status" className={tray.privacy}>{status}</p>}
          {issue&&<p role="alert" className="small danger">{issue}</p>}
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
              {item.inspected.format&&!item.inspected.issue&&workbenchFormats.has(item.inspected.format)&&<button type="button" className={"button match-action "+tray.action+" tone-green"} aria-label="Open in Workbench" disabled={busy} onClick={()=>void openWorkbench(item)}>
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
  const { favorite } = usePersonal();
  const favorites = useMemo(() => new Set(favorite),[favorite]);
  const scoped = useMemo(() => category ? tools.filter(tool => tool.category === category) : tools,[category,tools]);
  const navigationOrder = useMemo(() => orderToolsForNavigation(tools),[tools]);
  const results = useMemo(() => category || filter.trim() ? searchTools(filter,scoped,scoped.length) : navigationOrder,[category,filter,scoped,navigationOrder]);
  const categoryOptions = useMemo(() => {
    const enabled = new Set(tools.map(tool => tool.category));
    return navigationCategories.filter(item => enabled.has(item.id));
  },[tools]);
  return <><div className="directory-controls">
    <label className="inline-search"><Search size={18}/><input value={filter} onChange={event => {setFilter(event.target.value)}} placeholder="Search the catalog" aria-label="Search the catalog"/></label>
    {!initial && <label className="category-select"><span className="sr-only">Category</span><select value={category} onChange={event => {setCategory(event.target.value)}}><option value="">All categories</option>{categoryOptions.map(item => <option key={item.id} value={item.id}>{getCategory(item.id)?.name}</option>)}</select></label>}
    </div><p className="result-count" aria-live="polite">{results.length} {results.length === 1 ? "tool" : "tools"} <HardDrive size={14}/> Browser processing</p>
    <div className="tool-grid">{results.map(tool => <ToolCardView key={tool.id} tool={tool} saved={favorites.has(tool.id)}/>)}</div>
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

