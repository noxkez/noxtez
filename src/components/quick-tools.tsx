"use client";
import {useState,useEffect} from "react";
import Link from "next/link";
import { Archive, Blend, Braces, Calculator, CalendarDays, ClipboardList, CodeXml, FileMinus, FilePlus, FileText, Fingerprint, Focus, Grid2X2, Image, KeyRound, Layers, Maximize, Minimize, Paintbrush, Palette, Pipette, QrCode, ScanText, Shapes, SlidersHorizontal, Sun, Table2, Thermometer, Timer, Type, Zap } from "lucide-react";
import { getCategory,toolPath } from "@/lib/catalog";
import { useCatalog } from "./catalog-context";
import { ToolIcon } from "./icons";

const picks:Record<string,string[]> = {
  Popular:["hex-color-picker","pdf-merge","photo-editor","image-compress","qr-code","word-count","json-format","password","pdf-split","zip-create","pdf-compress","csv-studio"],
  Design:["hex-color-picker","image-colors","gradient-builder","palette-studio","shadow-designer","radius-designer","color-contrast","color-convert","image-crop","photo-editor","image-flip","image-resize"],
  Daily:["desk-calculator","quick-notes","task-list","focus-timer","world-clock","stopwatch","random-picker","date-differenceinyears","unit-convert","tip","discount","event-builder"],
  Documents:["pdf-editor","pdf-studio","pdf-compress","pdf-merge","pdf-split","pdf-sign","pdf-to-text","pdf-to-images","pdf-ocr","image-to-pdf","pdf-text-editor","pdf-annotate"],
  Photos:["photo-editor","screenshot-studio","image-crop","image-compress","image-resize","image-flip","image-watermark","strip-metadata","round-image","image-border","image-blur","meme-maker"],
  Work:["invoice-maker","receipt-maker","quote-maker","csv-studio","chart-studio","csv-pdf","zip-create","zip-extract","compare-text","loan-emi","gst","percentage"],
  Play:["random-picker","sudoku","tic-tac-toe","minesweeper","chess-clock","bingo","cube-timer","scoreboard","bracket","teams","dice","secret-santa"],
  Life:["journal","digital-detox","life-weeks","gift-finder","greeting-card","wedding-invite","emergency-card","panchang","rahu-kaal","baby-names","zodiac","vastu"],
  Media:["audio-trim","audio-speed","audio-normalize","audio-fade","audio-reverse","audio-mono","video-frame"],
  Code:["json-format","javascript-format","typescript-format","html-format","css-format","sql-format","graphql-format","cron-explain","json-types","yaml-format","markdown-format","uuid"]
};
export const quickGroups=Object.keys(picks);
const icons:Record<string,typeof Zap>={"hex-color-picker":Pipette,"image-colors":Palette,"photo-editor":SlidersHorizontal,"shadow-designer":Layers,"radius-designer":Shapes,"image-crop":Focus,"color-convert":Paintbrush,"gradient-builder":Blend,"color-gradient":Blend,"pdf-merge":FilePlus,"pdf-split":FileMinus,"word-count":ScanText,"zip-create":Archive,"focus-timer":Timer,"image-compress":Minimize,"image-resize":Maximize,"qr-code":QrCode,"json-format":Braces,password:KeyRound,hash:Fingerprint,"unit-temperature":Thermometer};
const defaults={image:Image,math:Calculator,pdf:FileText,developer:CodeXml,text:Type,data:Table2,calendar:CalendarDays,business:ClipboardList,general:Sun};
const tones=["purple","tomato","mint","gold","blue","pink","blue","gold","tomato","purple","mint","pink"];
export function QuickTools({featured}:{featured:string[]}){
  const [tab,setTab]=useState("Popular");
  const tools=useCatalog();
  const rows=Object.fromEntries(Object.entries(picks).map(([label,items])=>{
    const ids=label==="Popular"?[...featured.filter(id=>!picks.Popular.includes(id)&&!["csv-to-json","profit-margin"].includes(id)),...items]:items;
    return [label,Array.from(new Set(ids)).flatMap(id=>tools.find(t=>t.id===id)??[]).slice(0,12)];
  }));
  useEffect(()=>{try{const saved=localStorage.getItem("noxtez:quick");if(saved&&quickGroups.includes(saved)&&rows[saved]?.length)setTab(saved)}catch{}},[]);
  const selected=rows[tab]?.length?tab:Object.keys(rows).find(k=>rows[k].length)??tab;
  return <section className="quick-tools" aria-label="Quick actions">
    <div className="section-head"><h2><Zap size={22} fill="currentColor"/> Quick actions</h2>
      <Link className="button button-outline" href="/tools"><Grid2X2 size={16}/>All {tools.length} tools</Link></div>
    <div className="quick-filters">{Object.keys(rows).map(key=>rows[key].length>0&&<button type="button" key={key} aria-pressed={selected===key} onClick={()=>setTab(key)}>{key}</button>)}</div>
    <div className="quick-grid">{rows[selected].map((tool,i)=>{
      const Icon=icons[tool.id]??defaults[tool.category as keyof typeof defaults];
      return <Link key={tool.id} prefetch={false} href={toolPath(tool.id)} className="quick-item">
        <span className={"quick-icon qi-"+tones[i%tones.length]}>{Icon?<Icon size={20}/>:<ToolIcon name={getCategory(tool.category)!.icon}/>}</span>
        <b>{tool.title}</b>
      </Link>;
    })}</div>
  </section>;
}

