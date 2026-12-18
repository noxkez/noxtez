"use client";
import {useState} from "react";
import {Clipboard,Check} from "lucide-react";
export type EditorProps={id:string;files:File[];editDraftId?:string};
export function save(name:string,data:Blob|string){
 const url=URL.createObjectURL(typeof data==="string"?new Blob([data],{type:"text/plain;charset=utf-8"}):data);
 const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
export function saveCanvas(canvas:HTMLCanvasElement,name:string){canvas.toBlob(blob=>{if(blob)save(name,blob);},"image/png");}
export function Copy({text,label="Copy"}:{text:string;label?:string}){
 const [status,setStatus]=useState("");
 return <button type="button" className="button button-outline" onClick={async()=>{try{await navigator.clipboard.writeText(text);setStatus("Copied");}catch{setStatus("Select text to copy");}setTimeout(()=>setStatus(""),1800);}}>{status==="Copied"?<Check size={16}/>:<Clipboard size={16}/>}{status||label}</button>;
}
export function Range({name,value,onChange,min=0,max=100,step=1,unit=""}:{name:string;value:number;onChange:(v:number)=>void;min?:number;max?:number;step?:number;unit?:string}){
 return <label className="visual-range"><span>{name}<b>{value}{unit}</b></span><input type="range" aria-label={name} min={min} max={max} step={step} value={value} onChange={e=>onChange(+e.target.value)}/></label>;
}
export function Color({name,value,onChange}:{name:string;value:string;onChange:(v:string)=>void}){
 return <label className="visual-color"><input type="color" value={value} onChange={e=>onChange(e.target.value)}/><span>{name}</span><b>{value.toUpperCase()}</b></label>;
}
export function errorText(error:unknown){return error instanceof Error?error.message:"Could not process this file.";}

