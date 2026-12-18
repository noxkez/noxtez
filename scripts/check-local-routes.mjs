// Read-only checks against a local production preview with a full catalog.
import { readFile } from "node:fs/promises";
const origin="http://127.0.0.1:3000";
const get=async path=>{
  const response=await fetch(new URL(path,origin),{redirect:"error"});
  if(!response.ok)throw Error(path+" returned "+response.status);
  return response.text();
};
console.log("Local health",await get("/api/health"));
const sitemap=await get("/sitemap.xml");
const enabled=new Set([...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>new URL(m[1]).pathname).filter(p=>p.startsWith("/tools/")));
const inventory=await readFile(new URL("../TOOL_INVENTORY.md",import.meta.url),"utf8");
const routes=[...inventory.matchAll(/\x60(\/tools\/[\w-]+)\x60/g)].map(m=>m[1]);
if(!routes.length || routes.length!==enabled.size || routes.some(path=>!enabled.has(path)))throw Error("The local enabled catalog differs from the inventory.");
console.log(enabled.size,"tool URLs in the sitemap");
const failures=[];
let next=0;
await Promise.all(Array.from({length:3},async()=>{
  while(next<routes.length){
    const path=routes[next++];
    try{
      const html=await get(path);
      if(!html.includes("visual-studio") && (!html.includes("processor-input")||!html.includes("processor-output")||!html.includes("Run tool")))throw Error("Missing tool workspace");
    }catch(e){failures.push([path,String(e)]);}
  }
}));
if(failures.length){console.error(failures.slice(0,10));process.exitCode=1;}
console.log(routes.length-failures.length,"tool workspaces rendered successfully out of",routes.length);
for(const path of ["/","/tools","/about","/privacy","/terms","/contact","/community","/tez","/saved","/settings","/recent"]) await get(path);
console.log("Main pages loaded.");
const owner=await fetch(new URL("/owner",origin),{redirect:"error"});
if(owner.status===404&&!process.argv.includes("--require-owner")) console.log("Owner sign-in disabled in this local configuration.");
else if(!owner.ok||!(await owner.text()).includes("Owner email")) throw Error("Owner sign-in form unavailable.");
else console.log("Owner sign-in loaded.");
