"use client";

const database="noxtez-tool-browser-drafts";
const storeName="drafts";
export const persistentToolDraftLimits={files:12,perToolBytes:25_000_000,totalBytes:100_000_000,drafts:12};
const textLimit=250_000;

export type PersistentToolDraft={tool:string;revision:string;files:File[];text:string;values:Record<string,string>};
type DraftInput={files?:File[];text?:string;values?:Record<string,string>};
type StoredDraft=PersistentToolDraft & {bytes:number};

function access<T>(mode:IDBTransactionMode, work:(store:IDBObjectStore,finish:(result:T)=>void,fail:(error:Error)=>void)=>void){
  return new Promise<T>((resolve,reject)=>{
    const open=indexedDB.open(database,1);
    open.onupgradeneeded=()=>open.result.createObjectStore(storeName,{keyPath:"tool"});
    open.onerror=()=>reject(new Error("Browser draft storage is unavailable."));
    let blocked=false;
    open.onblocked=()=>{blocked=true;reject(new Error("An open tab is blocking browser draft storage."));};
    open.onsuccess=()=>{
      const db=open.result;
      if(blocked){db.close();return;}
      db.onversionchange=()=>db.close();
      const transaction=db.transaction(storeName,mode);
      let result:T,failure:Error|undefined;
      transaction.oncomplete=()=>{db.close();resolve(result);};
      transaction.onabort=()=>{db.close();reject(failure??new Error("The browser could not complete the draft change."));};
      const fail=(error:Error)=>{failure=error;transaction.abort();};
      try{work(transaction.objectStore(storeName),value=>{result=value;},fail);}
      catch(error){fail(error instanceof Error?error:new Error("Browser draft storage is unavailable."));}
    };
  });
}

function toolKey(tool:string){
  if(!/^[a-z0-9][a-z0-9:_-]{0,127}$/.test(tool))throw new Error("Invalid tool draft.");
}
function draftFields(input:DraftInput) {
  const files=input.files??[], text=input.text??"", values=input.values??{};
  if(!Array.isArray(files)||files.length>persistentToolDraftLimits.files||files.some(file=>!(file instanceof File))||
     typeof text!=="string"||text.length>textLimit||!values||typeof values!=="object"||Array.isArray(values))throw new Error("This draft has unsupported content.");
  const safeValues=Object.fromEntries(Object.entries(values).filter(([k,v])=>/^[a-zA-Z0-9_-]{1,80}$/.test(k)&&typeof v==="string"&&v.length<=3000));
  const textBytes=new Blob([JSON.stringify({text,values:safeValues})]).size;
  const bytes=files.reduce((sum,file)=>sum+file.size,0)+textBytes;
  if(textBytes>textLimit||bytes>persistentToolDraftLimits.perToolBytes)throw new Error("This draft is too large. Keep up to 25 MB per tool, including its options.");
  return {files,text,values:safeValues,bytes};
}

export async function readPersistentToolDraft(tool:string):Promise<PersistentToolDraft|undefined>{
  toolKey(tool);
  return access("readonly",(store,finish)=>{
    const req=store.get(tool);
    req.onsuccess=()=>{
      const row=req.result as StoredDraft|undefined;
      if(!row||row.tool!==tool||typeof row.revision!=="string"){finish(undefined);return;}
      try{
        const {files,text,values}=draftFields(row);
        finish({tool,revision:row.revision,files,text,values});
      }catch{finish(undefined);}
    };
  });
}

/** An absent revision is reserved for explicit UI opt-in. Autosave always supplies its last revision. */
export async function savePersistentToolDraft(tool:string,input:DraftInput,expectedRevision?:string|null):Promise<string>{
  toolKey(tool);
  const next=draftFields(input);
  return access("readwrite",(store,finish,fail)=>{
    const req=store.getAll();
    req.onsuccess=()=>{
      const rows=req.result as StoredDraft[];
      const current=rows.find(row=>row.tool===tool);
      if(expectedRevision!==undefined&&(current?.revision??null)!==expectedRevision){
        fail(new Error("This browser copy changed or was cleared in another tab. Select Keep to save the current draft again."));return;
      }
      const remaining=rows.filter(row=>row.tool!==tool);
      if(remaining.length>=persistentToolDraftLimits.drafts||next.bytes+remaining.reduce((sum,row)=>sum+(Number.isFinite(row.bytes)&&row.bytes>=0?row.bytes:Infinity),0)>persistentToolDraftLimits.totalBytes){
        fail(new Error("Browser recovery storage is full. Remove a saved tool draft or clear local data in Settings."));return;
      }
      try{
        const revision=crypto.randomUUID();
        store.put({tool,revision,...next} satisfies StoredDraft);
        finish(revision);
      }catch{fail(new Error("The browser could not keep this draft."));}
    };
  });
}

export async function forgetPersistentToolDraft(tool:string,revision?:string):Promise<void>{
  toolKey(tool);
  return access("readwrite",(store,finish,fail)=>{
    const req=store.get(tool);
    req.onsuccess=()=>{
      const row=req.result as StoredDraft|undefined;
      if(row&&revision!==undefined&&row.revision!==revision){
        fail(new Error("This browser copy changed in another tab. Reload before removing it."));return;
      }
      if(row)store.delete(tool);
      finish(undefined);
    };
  });
}

export async function clearPersistentToolDrafts():Promise<void>{
  if(!("indexedDB" in window))return;
  await access("readwrite",(store,finish)=>{
    const req=store.clear();
    req.onsuccess=()=>finish(undefined);
  });
}
