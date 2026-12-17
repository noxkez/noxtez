import { numeric,outputFile,type ToolRequest,type ToolOutput } from "./types";
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const codes = ".- -... -.-. -.. . ..-. --. .... .. .--- -.- .-.. -- -. --- .--. --.- .-. ... - ..- ...- .-- -..- -.-- --.. ----- .---- ..--- ...-- ....- ..... -.... --... ---.. ----.".split(" ");
function morse(text:string,decode:boolean){
  const words=text.trim().toUpperCase().split(decode?/\s*\/\s*/:/\s+/);
  return words.map(w=>(decode?w.split(/\s+/):[...w]).map(x=>{
    const char=decode?alphabet[codes.indexOf(x)]:codes[alphabet.indexOf(x)];
    if(!char)throw Error("Use A–Z and digits, or separate Morse letters with spaces and words with /.");
    return char;
  }).join(decode?"":" ")).join(decode?" ":" / ");
}
function report(text:string):ToolOutput{
  if (text.length>3_000_000) throw Error("Try a smaller passage.");
  return {text:text||"(empty result)"};
}
export async function runDaily({id,text,values:{a,b}}:ToolRequest):Promise<ToolOutput>{
  const lines=text.split(/\r?\n/);
  if(lines.length>30000)throw Error("Limit the input to 30,000 lines.");
  switch(id){
    case "replace-text":{
      if(!a)throw Error("Enter the text to find.");
      if(text.length/a.length*b.length>8e6 && text.split(a).length*b.length>3e6)throw Error("Replacement is too long.");
      return report(text.replaceAll(a,()=>b));
    }
    case "compare-text":{
      const {diffLines}=await import("diff");
      const result=diffLines(text,a,{timeout:2000});
      if(!result)throw Error("Use shorter drafts.");
      return report(result.flatMap(item=>item.value.replace(/\n$/,"").split("\n").map(line=>(item.added?"+ ":item.removed?"- ":"  ")+line)).join("\n"));
    }
    case "line-sort":return report(lines.sort(new Intl.Collator("en",{numeric:true}).compare).join("\n"));
    case "word-frequency":{
      const counts=new Map<string,number>();
      for(const word of text.toLowerCase().match(/[\p{L}\p{N}\p{M}]+/gu)??[])counts.set(word,(counts.get(word)??0)+1);
      return report([...counts].sort((x,y)=>y[1]-x[1]).map(([word,n])=>word+"\t"+n).join("\n"));
    }
    case "reverse-text": {
      const chars:string[]=[];
      for(const seg of new Intl.Segmenter(undefined,{granularity:"grapheme"}).segment(text)) chars.push(seg.segment);
      return report(chars.reverse().join(""));
    }
    case "line-numbers":return report(lines.map((v,i)=>i+1+". "+v).join("\n"));
    case "empty-lines":return report(lines.filter(v=>v.trim()).join("\n"));
    case "wrap-text":{
      const width=numeric(a,"Width",1,500,true);
      return report(text.split(/\r?\n\s*\r?\n/).map(p=>{
        const rows=[""];for(const word of p.trim().split(/\s+/)){
          const last=rows.length-1,old=rows[last];
          if(old && old.length+word.length+1>width)rows.push(word);
          else rows[last]=old?old+" "+word:word;
        }return rows.join("\n");
      }).join("\n\n"));
    }
    case "list-join":if(a.length>100)throw Error("Use a shorter separator.");return report(lines.join(a));
    case "email-extract":return report([...new Set(text.match(/[\w.+-]{1,64}@[\w.-]{1,250}\.[a-z]{2,63}\b/gi))].join("\n"));
    case "url-extract":return report([...new Set((text.match(/https?:\/\/[^\s<>"']+/gi)??[]).map(s=>s.replace(/[.,;!?)]+$/,"")))].join("\n"));
    case "html-escape":return report(text.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;"));
    case "yaml-json":return report(JSON.stringify((await import("yaml")).parse(text,{maxAliasCount:0}),null,2));
    case "json-yaml":return report((await import("yaml")).stringify(JSON.parse(text)));
    case "json-keys":{
      const out:string[]=[];
      function walk(value:unknown,path:string,depth:number){
        if(depth>60||path.length>2000||out.length>10000)throw Error("Use a smaller JSON object.");
        if(value && typeof value==="object" && Object.keys(value).length){
          for(const [k,v] of Object.entries(value))walk(v,path+"/"+k.replaceAll("~","~0").replaceAll("/","~1"),depth+1);
        }else out.push(path+" = "+JSON.stringify(value));
      }walk(JSON.parse(text),"",0);return report(out.join("\n"));
    }
    case "json-sort":return report(JSON.stringify(JSON.parse(text),(_,v)=>v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v,2));
    case "json-lines":{
      const arr:unknown=JSON.parse(text);if(!Array.isArray(arr))throw Error("Provide a JSON array.");
      return report(arr.map(o=>JSON.stringify(o)).join("\n"));
    }
    case "lines-json":return report(JSON.stringify(lines.filter(l=>l.trim()).map(l=>JSON.parse(l)),null,2));
    case "url-parts":{
      const u=new URL(text);
      return report(JSON.stringify({scheme:u.protocol,host:u.hostname,port:u.port,path:u.pathname,query:[...u.searchParams],fragment:u.hash},null,2));
    }
    case "query-string":{
      const obj=JSON.parse(text);
      if(!obj||typeof obj!=="object"||Array.isArray(obj)||Object.values(obj).some(x=>typeof x==="object"))throw Error("Use a flat JSON object of strings, numbers or booleans.");
      return report(new URLSearchParams(obj).toString());
    }
    case "utf8-hex":return report(Array.from(new TextEncoder().encode(text),n=>n.toString(16).padStart(2,"0")).join(" "));
    case "hex-utf8":{
      const compact=text.replace(/\s/g,"");
      if(compact.length%2||/[^a-f\d]/i.test(compact))throw Error("Enter pairs of hexadecimal digits.");
      return report(new TextDecoder("utf8",{fatal:true}).decode(Uint8Array.from(compact.match(/../g)??[],s=>parseInt(s,16))));
    }
    case "codepoints":return report([...text].map(c=>"U+"+c.codePointAt(0)!.toString(16).toUpperCase().padStart(4,"0")+" "+c).join("\n"));
    case "morse":return report(morse(text,a==="Decode"));
    case "color-convert":case "color-contrast":case "color-gradient":{
      const Color=(await import("colorjs.io")).default;
      const start=new Color(text.trim());
      if(id==="color-convert")return report(["hex","rgb","hsl","oklch"].map(space=>start.to(space==="hex"||space==="rgb"?"srgb":space).toString({format:space})).join("\n"));
      const end=new Color(a);
      if(start.alpha!==1||end.alpha!==1)throw Error("Choose opaque colors.");
      if(id==="color-contrast")return report(start.contrast(end,"WCAG21").toFixed(2)+":1");
      return report(start.steps(end,{space:"oklab",steps:numeric(b,"Steps",2,40,true)}).map(c=>c.to("srgb").toString({format:"hex"})).join("\n"));
    }
    case "regex":{
      if(a.length>200||text.length>10000)throw Error("Use up to 200 pattern characters and 10,000 text characters.");
      const matches=[];for(const match of text.matchAll(new RegExp(a,"gu"))){
        matches.push({index:match.index,match:match[0],groups:match.slice(1)});if(matches.length>=500)break;
      }return report(JSON.stringify(matches,null,2));
    }
    case "text-zip":{
      const {zipSync,strToU8}=await import("fflate");
      return outputFile("text.zip",new Blob([new Uint8Array(zipSync({"document.txt":strToU8(text)}))],{type:"application/zip"}));
    }
    case "blake3":{
      const {blake3}=await import("@noble/hashes/blake3.js");
      return report(Array.from(blake3(new TextEncoder().encode(text)),n=>n.toString(16).padStart(2,"0")).join(""));
    }
    default:throw Error("This tool is unavailable.");
  }
}
