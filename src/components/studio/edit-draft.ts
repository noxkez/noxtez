import {readTextDraft,saveTextDraft} from "@/lib/workspace-drafts";

export function readEditDraft(id?:string):Record<string,unknown>{
  if(!id)return {};
  try{
    const value:unknown=JSON.parse(readTextDraft(id)?.text??"");
    return value&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:{};
  }catch{return {};}
}
export function writeEditDraft(id:string|undefined,data:Record<string,unknown>):void{
  if(id)saveTextDraft(id,{text:JSON.stringify(data),values:{}});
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
