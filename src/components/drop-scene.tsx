"use client";
import {useEffect,useState} from "react";
import { FileText,Image,Palette,Pause,Play, Sparkle } from "lucide-react";
import Link from "next/link";
import {useCatalog} from "./catalog-context";
import {toolPath} from "@/lib/catalog";
export function DropScene({decoration}:{decoration?:"mobile"|"tray"}={}){
  const tools=useCatalog();
  const [pause,setPause]=useState(false);
  useEffect(()=>{if(decoration)return;setPause(document.documentElement.dataset.motion==="1" || localStorage.getItem("noxtez:motion")==="1" || matchMedia("(prefers-reduced-motion: reduce)").matches);},[decoration]);
  const tiles=[{id:"pdf-merge",Icon:FileText},{id:"photo-editor",Icon:Image},{id:"hex-color-picker",Icon:Palette}];
  return <div className={"drop-scene"+(decoration?" drop-decoration drop-decoration-"+decoration:pause?" paused":"")} aria-hidden={decoration?true:undefined} onPointerMove={e=>{
    if(decoration||pause||e.pointerType!=="mouse")return;
    const r=e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--yaw",((e.clientX-r.left)/r.width-.5)*22+"deg");
    e.currentTarget.style.setProperty("--pitch",((e.clientY-r.top)/r.height-.5)*-12+"deg");
  }} onPointerLeave={e=>{e.currentTarget.style.removeProperty("--yaw");e.currentTarget.style.removeProperty("--pitch");}}>
    <div className="scene-shadow"/><div className="folder-3d">
      <div className="folder-back"/><div className="folder-paper"/>
      {tiles.map(({id,Icon},i)=>{
        const tool=tools.find(t=>t.id===id);
        const content=<><Icon size={35} strokeWidth={2.1}/><i/></>;
        return <div key={id} className={"floating-file file-"+i}>{tool&&!decoration?<Link href={toolPath(id)} prefetch={false} title={tool.title} aria-label={"Open "+tool.title}>{content}</Link>:<span>{content}</span>}</div>;
      })}
      <div className="folder-front"><img className="folder-brand-mark" src="/noxtez-mark.svg" alt=""/></div>
    </div>
    <Sparkle className="twinkle twinkle-a" size={24} fill="currentColor"/><Sparkle className="twinkle twinkle-b" size={15} fill="currentColor"/>
    {!decoration&&<button className="motion-control" type="button" aria-label={pause?"Play animation":"Pause animation"} onClick={()=>setPause(!pause)}>{pause?<Play size={13}/>:<Pause size={13}/>}</button>}
  </div>;
}
