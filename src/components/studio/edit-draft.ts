import {readTextDraft,saveTextDraft} from "@/lib/workspace-drafts";
import {savePersistentToolDraft} from "@/lib/persistent-tool-drafts";

const devicePrefix="studio-device:";
const deviceEditBindings=new Map<string,{read:()=>string;write:(text:string)=>void}>();
const maxEditBytes=200_000;

export function bindPersistentStudioEdits(tool:string,initialRevision:string,files:File[],initialText:string,onError:(error:unknown)=>void){
  const id=devicePrefix+crypto.randomUUID();
  let revision=initialRevision, saved=initialText, pending:string|undefined, latest=initialText;
  let closed=false, failed=false;
  let writing:Promise<void>|undefined;
  async function flush(){
    while(pending!==undefined&&!failed){
      const text=pending;pending=undefined;
      if(text===saved)continue;
      try{
        // The store rejects missing or replaced rows and rotates the revision
        // atomically. An editor never opts itself in or re-creates a cleared copy.
        revision=await savePersistentToolDraft(tool,{files,text},revision);
        saved=text;
      }catch(error){
        failed=true;pending=undefined;
        if(!closed)onError(error);
      }
    }
  }
  function start(){
    if(writing||failed||pending===undefined)return;
    writing=flush().finally(()=>{writing=undefined;start();});
  }
  deviceEditBindings.set(id,{
    read:()=>latest,
    write:text=>{
      if(closed||failed||text===latest)return;
      if(text.length>maxEditBytes||new Blob([text]).size>maxEditBytes){
        onError(new Error("These edits are too large to keep. Export your work to save them."));
        return;
      }
      latest=text;pending=text;
      start();
    },
  });
  return {
    id,
    async close(){
      closed=true;
      deviceEditBindings.delete(id);
      while(writing)await writing;
      return revision;
    },
  };
}

export function readEditDraft(id?:string):Record<string,unknown>{
  if(!id)return {};
  try{
    const text=id.startsWith(devicePrefix)?deviceEditBindings.get(id)?.read():readTextDraft(id)?.text;
    const value:unknown=JSON.parse(text??"");
    return value&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:{};
  }catch{return {};}
}
export function writeEditDraft(id:string|undefined,data:Record<string,unknown>):void{
  if(!id)return;
  const text=JSON.stringify(data);
  if(id.startsWith(devicePrefix)){deviceEditBindings.get(id)?.write(text);return;}
  saveTextDraft(id,{text,values:{}});
}
export function colorDraft(value:unknown,fallback:string):string{
  return typeof value==="string"&&/^#[\da-f]{6}$/i.test(value)?value:fallback;
}
export function numberDraft(value:unknown,min:number,max:number,fallback:number):number{
  return typeof value==="number"&&Number.isFinite(value)&&value>=min&&value<=max?value:fallback;
}
export function textDraft(value:unknown,fallback:string):string{
  return typeof value==="string"&&value.length<=120?value:fallback;
}
