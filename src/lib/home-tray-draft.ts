"use client";

export type HomeTrayFile={id:string;file:File};
export type HomeTrayDraft={revision:string;files:HomeTrayFile[]};
export const homeTrayMaxFiles=12;
export const homeTrayMaxBytes=25_000_000;

const database="noxtez-home-tray-draft";
const storeName="tray";
const key="saved";

function validFiles(files:unknown):files is HomeTrayFile[]{
  return Array.isArray(files)&&files.length>0&&files.length<=homeTrayMaxFiles&&
    files.every(item=>item&&typeof item.id==="string"&&item.file instanceof File)&&
    new Set(files.map(item=>item.id)).size===files.length&&
    files.reduce((sum,item)=>sum+item.file.size,0)<=homeTrayMaxBytes;
}

function access<T>(mode:IDBTransactionMode,action:(store:IDBObjectStore,draft:HomeTrayDraft|null)=>T){
  return new Promise<T>((resolve,reject)=>{
    const request=indexedDB.open(database,1);
    request.onupgradeneeded=()=>request.result.createObjectStore(storeName);
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(new Error("Browser storage is unavailable."));
    request.onsuccess=()=>{
      const db=request.result;
      let tx:IDBTransaction;
      try{tx=db.transaction(storeName,mode);}catch(error){db.close();reject(error);return;}
      let result:T;
      tx.oncomplete=()=>{db.close();resolve(result);};
      tx.onabort=()=>{db.close();reject(tx.error??new Error("Browser storage could not be updated."));};
      const store=tx.objectStore(storeName);
      const read=store.get(key);
      read.onsuccess=()=>{
        const draft=read.result;
        const current=draft&&typeof draft.revision==="string"&&validFiles(draft.files)?draft:null;
        try{result=action(store,current);}catch(error){tx.abort();reject(error);}
      };
    };
  });
}
export const readHomeTrayDraft=()=>access("readonly",(_store,draft)=>draft);

// An atomic revision check protects data from stale copies in other tabs.
export async function replaceHomeTrayDraft(files:HomeTrayFile[],expectedRevision:string|null){
  if(files.length&&!validFiles(files))throw new Error("A saved tray can hold up to 12 files and 25 MB total.");
  return access("readwrite",(store,current):{changed:boolean;draft:HomeTrayDraft|null}=>{
    if((current?.revision??null)!==expectedRevision)return {changed:false,draft:current};
    if(!files.length){store.delete(key);return {changed:true,draft:null};}
    const draft={revision:crypto.randomUUID(),files:files.map(({id,file})=>({id,file}))};
    store.put(draft,key);
    return {changed:true,draft};
  });
}

export async function clearHomeTrayDraft(){
  if(!("indexedDB" in window))return;
  await access("readwrite",store=>{store.delete(key);});
}
