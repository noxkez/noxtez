import { tools } from "../src/lib/catalog";
import { operations } from "../src/lib/operations";
import { runTool } from "../src/engine/run";
async function main(){
 let pass=0;
 for(const t of tools.filter(t=>operations.has(t.id))){
  try{
   const out=await runTool({id:t.id,text:t.sample??"",files:[],values:{}});
   const v=out.text??out.files?.[0]?.blob.size;
   if(!v || v==="{}"||v==="[]"||v==="(empty text)"||String(v).startsWith("Does not match")||String(v).includes("NaN"))throw Error(String(v));
   if(process.argv.includes("--show")) console.log(t.id,JSON.stringify(v).slice(0,65));
   pass++;
  }catch(e){ console.error(t.id,String(e).slice(0,120)); }
 }
 console.log(pass,"passed of",operations.size);
 if(pass!==operations.size)process.exitCode=1;
}
main();
