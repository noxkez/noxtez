"use client";

export type WorkbenchStep = {id:string;options?:Record<string,string|number|boolean>};
export type WorkbenchCopy = {revision:string;planRevision:string;file:File;steps:WorkbenchStep[]};

const dbName="noxtez-workbench-copy";
const storeName="copies";
const copyKey="current";
const channelName="noxtez:workbench-copy";
const localEvent="noxtez:workbench-copy-changed";
const maxBytes=25_000_000;
const maxSteps=10;

// Only recognized operation IDs and bounded, non-private numeric parameters persist.
const stepIds=new Set(["csv-trim","csv-deduplicate","csv-fill-blanks","csv-mask-emails","csv-to-json",
  "json-format","json-minify","json-sort-keys","json-mask-secrets","json-to-csv",
  "image-resize","image-webp","image-strip-metadata","pdf-compress","pdf-strip-metadata","pdf-remove-blank"]);
export function safeWorkbenchSteps(raw:unknown):WorkbenchStep[]{
  if(!Array.isArray(raw)||raw.length>maxSteps)return [];
  const steps:WorkbenchStep[]=[];
  for(const item of raw){
    if(!item||typeof item!=="object"||typeof item.id!=="string"||!stepIds.has(item.id))return [];
    const step:WorkbenchStep={id:item.id};
    const key=item.id==="image-resize"?"maxWidth":item.id==="image-webp"?"quality":null;
    const value=key&&item.options?.[key];
    if(key&&typeof value==="number"&&Number.isInteger(value)&&value>=0&&value<=20_000)step.options={[key]:value};
    steps.push(step);
  }
  return steps;
}

function copyTransaction<T>(mode:IDBTransactionMode, fn:(store:IDBObjectStore,current:WorkbenchCopy|null)=>T):Promise<T>{
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open(dbName,1);
    request.onupgradeneeded=()=>request.result.createObjectStore(storeName);
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(new Error("Browser storage is unavailable."));
    request.onsuccess=()=>{
      const db=request.result;
      let transaction:IDBTransaction;
      try{transaction=db.transaction(storeName,mode);}catch(error){db.close();reject(error);return;}
      let result:T;
      transaction.oncomplete=()=>{db.close();resolve(result);};
      transaction.onabort=()=>{db.close();reject(transaction.error??new Error("Browser storage could not be updated."));};
      const store=transaction.objectStore(storeName);
      const read=store.get(copyKey);
      read.onsuccess=()=>{
        const found=read.result as WorkbenchCopy|undefined;
        const current=found&&typeof found.revision==="string"&&typeof found.planRevision==="string"&&
          found.file instanceof File&&found.file.size<=maxBytes
          ?{...found,steps:safeWorkbenchSteps(found.steps)}:null;
        try{result=fn(store,current);}catch(error){transaction.abort();reject(error);}
      };
    };
  });
}
function changed(){
  window.dispatchEvent(new Event(localEvent));
  try{const channel=new BroadcastChannel(channelName);channel.postMessage(null);channel.close();}catch{/* Open tabs also check on focus. */}
}
export function watchWorkbenchCopy(listener:()=>void){
  window.addEventListener(localEvent,listener);
  window.addEventListener("focus",listener);
  let channel:BroadcastChannel|undefined;
  try{channel=new BroadcastChannel(channelName);channel.addEventListener("message",listener);}catch{/* BroadcastChannel is optional. */}
  return ()=>{window.removeEventListener(localEvent,listener);window.removeEventListener("focus",listener);channel?.close();};
}
export const readWorkbenchCopy=()=>copyTransaction("readonly",(_store,current)=>current);
export async function saveWorkbenchCopy(file:File,steps:WorkbenchStep[],expectedRevision:string|null){
  if(!(file instanceof File)||file.size>maxBytes)throw new Error("This file exceeds the 25 MB browser copy limit.");
  const next=await copyTransaction("readwrite",(store,current)=>{
    if((current?.revision??null)!==expectedRevision)return null;
    const copy:WorkbenchCopy={revision:crypto.randomUUID(),planRevision:crypto.randomUUID(),file,steps:safeWorkbenchSteps(steps)};
    store.put(copy,copyKey);return copy;
  });
  if(next)changed();
  return next;
}
export async function updateWorkbenchCopySteps(revision:string,expectedPlanRevision:string,steps:WorkbenchStep[]){
  return copyTransaction("readwrite",(store,current)=>{
    if(!current||current.revision!==revision||current.planRevision!==expectedPlanRevision)return null;
    const planRevision=crypto.randomUUID();
    store.put({...current,planRevision,steps:safeWorkbenchSteps(steps)},copyKey);return planRevision;
  });
}
export async function forgetWorkbenchCopy(expectedRevision:string){
  const removed=await copyTransaction("readwrite",(store,current)=>{
    if((current?.revision??null)!==expectedRevision)return false;
    store.delete(copyKey);return true;
  });
  if(removed)changed();
  return removed;
}
export async function clearWorkbenchLocalData(){
  if(!("indexedDB" in window))return;
  await copyTransaction("readwrite",store=>{store.delete(copyKey);});
  try{
    for(let i=localStorage.length-1;i>=0;i--){
      const key=localStorage.key(i);
      if(key?.startsWith("noxtez:workbench-recipe:v1:"))localStorage.removeItem(key);
    }
    sessionStorage.removeItem("noxtez:workbench-plan:v1");
  }catch{/* File removal does not depend on access to Web Storage. */}
  changed();
}
