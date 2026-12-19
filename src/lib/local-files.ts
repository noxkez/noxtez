"use client";
import {clearAllActiveTabFiles} from "./active-tab-files";
import {clearWorkspaceFiles} from "./workspace-drafts";
export type RecentFile={key:string;name:string;size:number;time:number;tool:string;file?:File};
const storeName="noxtez-recent";
export function preference(key:string){
  try{return localStorage.getItem("noxtez:"+key)==="1";}catch{return false;}
}
function access<T>(write:boolean,op:(store:IDBObjectStore)=>IDBRequest<T>){
  return new Promise<T>((resolve,reject)=>{
    const open=indexedDB.open(storeName,1);
    open.onupgradeneeded=()=>open.result.createObjectStore("recent",{keyPath:"key"});
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result;
      const tx=db.transaction("recent",write?"readwrite":"readonly");
      const req=op(tx.objectStore("recent"));
      tx.oncomplete=()=>{db.close();resolve(req.result);};
      tx.onabort=()=>{db.close();reject(tx.error);};
    };
  });
}
export const listLocal=async()=>((await access(false,s=>s.getAll())) as RecentFile[]).sort((a,b)=>b.time-a.time);
const notify=()=>window.dispatchEvent(new Event("noxtez:files"));
export async function clearLocal(includeActiveTabFiles=false){
  if(!("indexedDB" in window))return;
  if(includeActiveTabFiles)await clearAllActiveTabFiles();
  await access(true,s=>s.clear());await clearWorkspaceFiles();notify();
}
export async function forgetFile(key:string){await access(true,s=>s.delete(key));notify();}
export async function dropCopies(){
  await clearWorkspaceFiles();
  for(const item of await listLocal()){
    if(item.file){delete item.file;await access(true,s=>s.put(item));}
  }
  notify();
}
let serial=Promise.resolve();
export function rememberFiles(files:File[],tool:string){
  if(!preference("history")||!files.length)return;
  const copies=preference("copies");
  serial=serial.then(async()=>{
    for(const file of files.slice(-12)){
      if(!preference("history")||file.name.startsWith("clipboard."))continue;
      const key=JSON.stringify([tool,file.name,file.size,file.lastModified]);
      const entry:RecentFile={key,name:file.name,size:file.size,time:Date.now(),tool};
      if(copies&&preference("copies")&&file.size<=25_000_000)entry.file=file;
      await access(true,s=>s.put(entry));
    }
    for(const item of (await listLocal()).slice(12))await forgetFile(item.key);
    notify();
  }).catch(()=>{window.dispatchEvent(new Event("noxtez:file-error"));});
}
