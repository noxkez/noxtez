"use client";

import {workspaceTabId} from "./workspace-drafts";

export const activeTabFileLimits={files:12,perWorkspaceBytes:70_000_000,metadataBytes:16_000,totalBytes:210_000_000,entries:40};
const database="noxtez-active-tab-files";
const storeName="workspaces";
const epochKey="noxtez:active-tab-files-epoch";
const latestPrefix="noxtez:active-tab-file:";
function latest(key:string){try{return sessionStorage.getItem(latestPrefix+key);}catch{return null;}}
function markLatest(key:string,revision:string){try{sessionStorage.setItem(latestPrefix+key,revision);}catch{/* Recovery remains best-effort. */}}

export type ActiveTabFileDraft={files:File[];metadata?:string;revision:string};
type Stored=ActiveTabFileDraft & {key:string;bytes:number;touched:number;epoch:string};

let writes:Promise<unknown>=Promise.resolve();
function serial<T>(action:()=>Promise<T>):Promise<T>{
  const next=writes.then(action);
  writes=next.catch(()=>{});
  return next;
}
function epoch(){
  try{return localStorage.getItem(epochKey)??"";}catch{return null;}
}
function storageKey(workspaceId:string,create:boolean){
  if(!/^[a-z0-9][a-z0-9:_-]{0,127}$/.test(workspaceId))return null;
  const tab=workspaceTabId(create);
  return tab?tab+":"+workspaceId:null;
}
function bytes(files:readonly File[],metadata?:string){
  return files.reduce((sum,file)=>sum+file.size,0)+(metadata===undefined?0:new Blob([metadata]).size);
}
function valid(files:unknown,metadata:unknown):files is File[]{
  return Array.isArray(files)&&files.length<=activeTabFileLimits.files&&files.every(file=>file instanceof File)&&
    (metadata===undefined||typeof metadata==="string"&&new Blob([metadata]).size<=activeTabFileLimits.metadataBytes)&&
    files.reduce((sum,file)=>sum+(file as File).size,0)<=activeTabFileLimits.perWorkspaceBytes;
}
function access<T>(mode:IDBTransactionMode,op:(store:IDBObjectStore,finish:(result:T)=>void)=>void){
  return new Promise<T>((resolve,reject)=>{
    const open=indexedDB.open(database,1);
    let abandoned=false,tx:IDBTransaction|undefined;
    function unavailable(reason:unknown){
      abandoned=true;clearTimeout(timer);
      try{tx?.abort();}catch{/* Already finished. */}
      reject(reason);
    }
    const timer=setTimeout(()=>unavailable(new Error("Browser file recovery timed out.")),1500);
    open.onupgradeneeded=()=>open.result.createObjectStore(storeName,{keyPath:"key"});
    open.onerror=()=>unavailable(open.error);
    open.onblocked=()=>unavailable(new Error("Browser file recovery storage is unavailable."));
    open.onsuccess=()=>{
      const db=open.result;
      if(abandoned){db.close();return;}
      try{tx=db.transaction(storeName,mode);}
      catch(error){db.close();unavailable(error);return;}
      let result:T;
      tx.oncomplete=()=>{clearTimeout(timer);db.close();resolve(result);};
      tx.onabort=()=>{clearTimeout(timer);db.close();reject(tx?.error??new Error("Browser file recovery was interrupted."));};
      try{op(tx.objectStore(storeName),value=>{result=value;});}
      catch(error){unavailable(error);}
    };
  });
}
export async function readActiveTabFileDraft(workspaceId:string):Promise<ActiveTabFileDraft|null>{
  const key=storageKey(workspaceId,false),generation=epoch();
  if(!key||generation===null)return null;
  try{
    return await serial(()=>access<ActiveTabFileDraft|null>("readonly",(store,done)=>{
      const request=store.get(key);
      request.onsuccess=()=>{
        const item=request.result as Stored|undefined;
        const marker=latest(key);
        const revision=marker?.startsWith(generation+"|")?marker.slice(generation.length+1):undefined;
        if(epoch()!==generation||revision==="-"){done(null);return;}
        if(!item||item.epoch!==generation||typeof item.revision!=="string"||!valid(item.files,item.metadata)||(revision&&item.revision!==revision)){
          done(revision?{files:[],revision}:null);return;
        }
        done({files:item.files,metadata:item.metadata,revision:item.revision});
      };
    }));
  }catch{return null;}
}
export async function readActiveTabFiles(workspaceId:string):Promise<File[]|null>{
  return (await readActiveTabFileDraft(workspaceId))?.files??null;
}
async function replace(workspaceId:string,files:readonly File[],metadata?:string){
  const key=storageKey(workspaceId,true),generation=epoch();
  if(!key||generation===null)return false;
  const supported=valid(files,metadata);
  // Empty explicitly marks a removed input, including when the newest source
  // exceeds storage limits. An older file must not reappear as the active one.
  const kept=supported?[...files]:[];
  const details=supported?metadata:undefined;
  const size=bytes(kept,details),revision=crypto.randomUUID();
  markLatest(key,generation+"|"+revision);
  return serial(()=>access<boolean>("readwrite",(store,done)=>{
    const request=store.getAll();
    request.onsuccess=()=>{
      if(epoch()!==generation){done(false);return;}
      const existing=(request.result as Stored[]).sort((a,b)=>b.touched-a.touched);
      let used=size,count=1;
      for(const item of existing){
        if(item.key===key)continue;
        if(item.epoch!==generation||!Number.isSafeInteger(item.bytes)||item.bytes<0||
          count>=activeTabFileLimits.entries||used+item.bytes>activeTabFileLimits.totalBytes){store.delete(item.key);continue;}
        count++;used+=item.bytes;
      }
      store.put({key,files:kept,metadata:details,revision,bytes:size,touched:Date.now(),epoch:generation} satisfies Stored);
      done(supported);
    };
  }));
}
export async function saveActiveTabFiles(workspaceId:string,files:readonly File[],metadata?:string):Promise<boolean>{
  try{return await replace(workspaceId,files,metadata);}catch{return false;}
}
export async function clearActiveTabFiles(workspaceId:string):Promise<void>{
  if(!await replace(workspaceId,[]))throw new Error("Browser file recovery was not cleared.");
}
export async function discardActiveTabFiles(workspaceId:string):Promise<void>{
  const key=storageKey(workspaceId,false),generation=epoch();
  if(!key||generation===null)return;
  markLatest(key,generation+"|-");
  await serial(()=>access<void>("readwrite",(store,done)=>{
    if(epoch()!==generation){done(undefined);return;}
    const request=store.delete(key);
    request.onsuccess=()=>done(undefined);
  }));
}
export async function clearAllActiveTabFiles():Promise<void>{
  if(typeof indexedDB==="undefined")return;
  // Rotate before enqueuing the clear: work scheduled under the old
  // generation is invalid even if another tab gets its transaction later.
  try{localStorage.setItem(epochKey,crypto.randomUUID());}catch{/* The store can still be cleared. */}
  await serial(()=>access<void>("readwrite",(store,done)=>{
    const request=store.clear();
    request.onsuccess=()=>done(undefined);
  }));
}
