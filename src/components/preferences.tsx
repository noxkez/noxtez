"use client";
import {useEffect,useState} from "react";
import {useRouter} from "next/navigation";
import Link from "next/link";
import {Clock,File,Monitor,Moon,Settings2,Sun,Star,Trash2} from "lucide-react";
import { clearPersistentToolDrafts } from "@/lib/persistent-tool-drafts";
import { clearHomeTrayDraft } from "@/lib/home-tray-draft";
import { clearWorkbenchLocalData } from "@/lib/workbench-copy";
import {clearPersonal,clearRecent,usePersonal} from "@/lib/personal";
import {clearTextDraft} from "@/lib/workspace-drafts";
import {listLocal,preference,clearLocal,forgetFile,dropCopies,type RecentFile} from "@/lib/local-files";
import {stageFiles,fileSize} from "@/lib/files";
import {toolPath,getCategory} from "@/lib/catalog";
import {useCatalog} from "./catalog-context";
import {quickGroups} from "./quick-tools";
import {ToolIcon} from "./icons";

function useFiles(){
 const [rows,set]=useState<RecentFile[]>([]),[issue,warn]=useState("");
 useEffect(()=>{
   const read=()=>void listLocal().then(set).catch(()=>warn("Local file history is unavailable in this browser."));
   const err=()=>warn("A file could not be saved. Check your device storage.");
   read();window.addEventListener("noxtez:files",read);window.addEventListener("noxtez:file-error",err);
   return ()=>{window.removeEventListener("noxtez:files",read);window.removeEventListener("noxtez:file-error",err);};
 },[]);
 return {rows,issue};
}
export function RecentPanel({full=false}:{full?:boolean}){
 const {rows,issue}=useFiles(),tools=useCatalog(),router=useRouter(),personal=usePersonal();
 const [history,load]=useState(false);
 useEffect(()=>load(preference("history")),[]);
 const frequent=tools.filter(t=>personal.counts[t.id]).sort((a,b)=>personal.counts[b.id]-personal.counts[a.id]).slice(0,20);
 const fav=personal.favorite.flatMap(id=>tools.find(t=>t.id===id)??[]),recent=personal.recent.flatMap(id=>tools.find(t=>t.id===id)??[]);
 return <div className="return-area">
 <div className="recent-block"><div className="section-head"><h2><Clock size={19}/>Recent files</h2><Link href="/settings" className="button button-outline action-small"><Settings2 size={16}/>Settings</Link></div>
  <div className="return-box">
   {issue?<p>{issue}</p>:!rows.length?<><b>{history?"Your next file will appear here":"File history is off"}</b><p>{history?"Recent files stay in this browser.":"Turn on local history in Settings to remember filenames. Saving file copies is optional."}</p></>:rows.slice(0,full?12:3).map(row=>{
     const tool=tools.find(t=>t.id===row.tool);
     return <div className="recent-file" key={row.key}><File size={17}/><div><b>{row.name}</b><small>{tool?.title??"Unavailable"} · {fileSize(row.size)} · {new Date(row.time).toLocaleDateString()}</small></div>
      {tool&&<button className="button button-outline action-small" onClick={()=>{if(row.file)stageFiles(tool.id,[row.file]);router.push(toolPath(tool.id));}}>{row.file?"Reopen":"Open tool"}</button>}
      <button className="icon-button" aria-label={"Forget "+row.name} onClick={()=>void forgetFile(row.key)}><Trash2 size={15}/></button>
     </div>;
   })}
  </div>
  {recent.length>0&&<><h3>Recently used</h3><div className="visual-row">{recent.slice(0,full?30:5).map(t=><Link href={toolPath(t.id)} key={t.id} className="button button-outline action-small">{t.title}</Link>)}</div></>}
 </div>
 <div><div className="section-head"><h2><Star size={19}/>Your favorites</h2></div>
 <div className="return-box">{!fav.length?<><b>Keep your go-to tools here</b><p>Use the star on any tool to pin it to your dashboard.</p></>:fav.slice(0,full?100:5).map(t=><Link className="favorite-line" href={toolPath(t.id)} key={t.id}><ToolIcon name={t.icon??getCategory(t.category)!.icon} size={17}/>{t.title}</Link>)}</div></div>
 {!full && frequent.length>=3 && <section className="local-ranking"><div><h2>Most used on this device</h2><p>Based on tool activity in this browser.</p></div>
 <div>{frequent.map((t,i)=><Link key={t.id} href={toolPath(t.id)} prefetch={false}><small>{String(i+1).padStart(2,"0")}</small><ToolIcon name={t.icon??getCategory(t.category)!.icon} size={17}/><b>{t.title}</b><small>{personal.counts[t.id]}×</small></Link>)}</div></section>}
 </div>;
}
function sizeLocal(){
 let n=0;
 for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k?.startsWith("noxtez:"))n+=new Blob([k,localStorage.getItem(k)??""]).size;}
 return n;
}
export function Preferences(){
 const [quick,changeGroup]=useState("Popular"),[track,setTrack]=useState(true);
 const [scheme,setScheme]=useState("system"),[motion,setMotion]=useState(false),[large,setLarge]=useState(false),[history,setHistory]=useState(false),[copies,setCopies]=useState(false),[confirm,setConfirm]=useState(false);
 const [bytes,setBytes]=useState(0),[note,setNote]=useState("");
 const {rows,issue}=useFiles(),personal=usePersonal();
 useEffect(()=>{const read=()=>{try{changeGroup(localStorage.getItem("noxtez:quick")||"Popular");setTrack(!preference("no-tools"))}catch{}setMotion(preference("motion"));setLarge(preference("large"));setScheme(document.documentElement.dataset.theme??"system");setHistory(preference("history"));setCopies(preference("copies"));try{setBytes(sizeLocal());}catch{setNote("This browser blocks local storage.");}};
 read();window.addEventListener("noxtez:prefs",read);return ()=>window.removeEventListener("noxtez:prefs",read);},[rows,personal]);
 async function apply(key:string,value:string){
  try{
    localStorage.setItem("noxtez:"+key,value);
    if(key==="theme")document.documentElement.dataset.theme=value;
    if(value==="0"&&key==="history"){localStorage.setItem("noxtez:copies","0");await clearLocal();}
    if(value==="0"&&key==="copies")await dropCopies();
    window.dispatchEvent(new Event("noxtez:prefs"));setNote("Preferences saved.");
  }catch{setNote("Could not update browser storage.");}
 }
 function flip(key:string,label:string,current:boolean,disabled=false){return <button type="button" className="setting-switch" role="switch" aria-label={label} aria-checked={current} disabled={disabled} onClick={()=>void apply(key,current?"0":"1")}><span/>{current?"On":"Off"}</button>;}
 const stats=bytes+rows.reduce((n,r)=>n+(r.file?.size??0)+new Blob([r.name,r.key]).size,0);
 return <div className="panel preferences">
  <section><div><h2>Theme</h2><p>Choose white, jet black or your device preference.</p></div>
    <div className="visual-row">{[["light","White"],["dark","Jet black"],["system","System"]].map(([key,label],i)=>{const Icon=[Sun,Moon,Monitor][i];return <button key={key} className="button button-outline" aria-pressed={scheme===key} onClick={()=>void apply("theme",key)}><Icon size={17}/>{label}</button>;})}</div></section>
  <section><div><h2>Start with your tools</h2><p>Choose which quick actions appear first on the homepage.</p></div><label className="field"><span className="sr-only">First quick actions</span><select value={quick} onChange={e=>void apply("quick",e.target.value)}>{quickGroups.map(k=><option key={k}>{k}</option>)}</select></label></section>
  <section><div><h2>Recent files</h2><p>Keep the last 12 names, sizes and tool choices in this browser. Turning this off clears all recent files.</p></div><div className="visual-row">{flip("history","Remember recent files",history)}<button className="button button-outline" disabled={!rows.length} onClick={()=>void clearLocal()}>Clear files</button></div></section>
  <section><div><h2>Keep local copies</h2><p>Reopen files up to 25 MB without selecting them again, including the latest working files in this tab. Turning this off removes stored copies.</p></div>{flip("copies","Keep file copies",copies,!history)}</section>
  <section><div><h2>Reduce motion</h2><p>Pause decorative animation and transitions.</p></div>{flip("motion","Reduce motion",motion)}</section>
  <section><div><h2>Larger input text</h2><p>Enlarge text in editors and form fields.</p></div>{flip("large","Larger input text",large)}</section>
  <section><div><h2>Private tool use</h2><p>Pause recording new tool visits and personal rankings on this device.</p></div>{flip("no-tools","Private tool use",!track)}</section>
  <section><div><h2>Recently used tools</h2><p>{personal.recent.length} tools in your history. Favorites are kept separately.</p></div><button className="button button-outline" onClick={clearRecent} disabled={!personal.recent.length}>Clear tool history</button></section>
  <section><div><h2>Local data</h2><p>About {fileSize(stats)} of preferences, history, files and notes in this browser, excluding saved recovery copies. Clearing local data also removes those copies and leaves your community account intact.</p></div>
  {confirm?<div className="visual-row"><button className="button destructive" onClick={async()=>{try{await clearLocal(true);await clearWorkbenchLocalData();await clearHomeTrayDraft(); await clearPersistentToolDrafts();clearTextDraft();clearPersonal();window.location.reload();}catch{setNote("Could not clear local data.");}}}>Confirm clear</button><button className="button button-outline" onClick={()=>setConfirm(false)}>Cancel</button></div>:<button className="button button-outline" onClick={()=>setConfirm(true)}>Clear local data</button>}</section>
  <p role="status">{issue||note}</p>
 </div>;
}
