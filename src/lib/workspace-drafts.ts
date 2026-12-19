"use client";

const textPrefix="noxtez:tool-draft:";
const tabKey="noxtez:workspace-tab";
const textMax=250_000;
const textCount=6;
const maxFileDrafts=3;
const maxDraftFileBytes=25_000_000;
const maxDraftFiles=12;
const maxFileAge=12*60*60*1000;
type TextDraft={text:string;values:Record<string,string>};
type FileDraft={key:string;tool:string;time:number;files:File[];revision?:string;consent?:"tab"};

export function readTextDraft(id:string):TextDraft|null {
  try {
    const raw=sessionStorage.getItem(textPrefix+id);
    if(!raw || raw.length>textMax || new Blob([raw]).size>textMax)return null;
    const data:unknown=JSON.parse(raw);
    if(!data||typeof data!=="object"||!("text" in data)||typeof data.text!=="string"||
      !("values" in data)||!data.values||typeof data.values!=="object"||Array.isArray(data.values))return null;
    return {text:data.text,values:Object.fromEntries(Object.entries(data.values).filter(([,v])=>typeof v==="string"))};
  }catch{return null;}
}

export function saveTextDraft(id:string,data:TextDraft):boolean {
  try{
    const key=textPrefix+id;
    const serialized=JSON.stringify(data);
    if(new Blob([serialized]).size>textMax) {
      // Never restore an outdated partial draft as if it were the current input.
      sessionStorage.removeItem(key); return false;
    }
    const keys=Array.from({length:sessionStorage.length},(_,i)=>sessionStorage.key(i))
      .filter((k):k is string=>!!k&&k.startsWith(textPrefix)&&k!==key);
    for(const older of keys.slice(0,Math.max(0,keys.length-textCount+1)))sessionStorage.removeItem(older);
    sessionStorage.setItem(key,serialized); return true;
  }catch{return false;}
}

export function clearTextDraft(id?:string):void{
  try{
    if(id!==undefined){sessionStorage.removeItem(textPrefix+id); return;}
    for(let i=sessionStorage.length-1;i>=0;i--){
      const key=sessionStorage.key(i); if(key?.startsWith(textPrefix))sessionStorage.removeItem(key);
    }
  }catch{/* Storage can be unavailable. */}
}

function mayKeepFiles(){
  try{return localStorage.getItem("noxtez:history")==="1"&&localStorage.getItem("noxtez:copies")==="1";}
  catch{return false;}
}
export function workspaceTabId(create:boolean):string|null{
  try{
    let id=sessionStorage.getItem(tabKey);
    if(!id&&create){id=crypto.randomUUID();sessionStorage.setItem(tabKey,id);}
    return id;
  }catch{return null;}
}
function accessFileDrafts<T>(mode:IDBTransactionMode,op:(store:IDBObjectStore,done:(result:T)=>void)=>void){
  return new Promise<T>((resolve,reject)=>{
    const open=indexedDB.open("noxtez-workspace-drafts",1);
    open.onupgradeneeded=()=>open.result.createObjectStore("files",{keyPath:"key"});
    open.onerror=()=>reject(open.error);
    open.onblocked=()=>reject(new Error("Local file drafts are unavailable."));
    open.onsuccess=()=>{
      const db=open.result;
      const tx=db.transaction("files",mode);
      let result:T;
      tx.oncomplete=()=>{db.close();resolve(result);};
      tx.onabort=()=>{db.close();reject(tx.error);};
      op(tx.objectStore("files"),value=>{result=value;});
    };
  });
}
export async function restoreWorkspaceFileDraft(tool:string):Promise<FileDraft|undefined>{
  const key=workspaceTabId(false);
  if(!key)return undefined;
  try {
    const result=await accessFileDrafts<FileDraft|undefined>("readwrite",(store,done)=>{
      const request=store.get(key);
      request.onsuccess=()=>{
        const found=request.result as FileDraft|undefined;
        const age=found?Date.now()-found.time:0;
        if(found&&(!Number.isFinite(age)||age<0||age>=maxFileAge)){store.delete(key);done(undefined);return;}
        done(found);
      };
    });
    return result?.tool===tool&&(result.consent==="tab"||mayKeepFiles())&&Date.now()-result.time<maxFileAge&&
      Array.isArray(result.files)&&result.files.length<=maxDraftFiles&&result.files.every(f=>f instanceof File)&&
      result.files.reduce((sum,file)=>sum+file.size,0)<=maxDraftFileBytes?result:undefined;
  }catch{return undefined;}
}
export async function restoreWorkspaceFiles(tool:string):Promise<File[]>{
  return (await restoreWorkspaceFileDraft(tool))?.files??[];
}
export async function saveWorkspaceFiles(tool:string,files:File[],consent?:"tab"):Promise<string|undefined>{
  const allowed=()=>consent==="tab"||mayKeepFiles();
  const key=workspaceTabId(!!files.length&&allowed());
  if(!key)return;
  try {
    return await accessFileDrafts<string|undefined>("readwrite",(store,done)=>{
      const all=store.getAll();
      all.onsuccess=()=>{
        const time=Date.now();
        const entries=(all.result as FileDraft[]).sort((a,b)=>b.time-a.time);
        if(!files.length || !allowed() || files.length>(consent==="tab"?1:maxDraftFiles) ||
          files.reduce((sum,file)=>sum+file.size,0)>maxDraftFileBytes){
          if(entries.some(entry=>entry.key===key&&entry.tool===tool))store.delete(key);
          done(undefined);return;
        }
        const remaining=entries.filter(entry=>entry.key!==key);
        for(const [i,entry] of remaining.entries()){
          if(i>=maxFileDrafts-1 || time-entry.time>=maxFileAge)store.delete(entry.key);
        }
        const revision=crypto.randomUUID();
        store.put({key,tool,time,files,revision,...(consent?{consent}:{})} satisfies FileDraft);done(revision);
      };
    });
  } catch{/* Do not prevent processing if the browser declines file storage. */}
}
export async function forgetWorkspaceFileDraft(tool:string,revision:string):Promise<void>{
  const key=workspaceTabId(false);
  if(!key)return;
  await accessFileDrafts<void>("readwrite",(store,done)=>{
    const request=store.get(key);
    request.onsuccess=()=>{
      const found=request.result as FileDraft|undefined;
      if(found?.tool===tool&&found.revision===revision)store.delete(key);
      done(undefined);
    };
  });
}
export async function clearWorkspaceFiles():Promise<void>{
  if(!("indexedDB" in window))return;
  await accessFileDrafts<void>("readwrite",(store,done)=>{
    const request=store.clear();
    request.onsuccess=()=>done(undefined);
  });
}
