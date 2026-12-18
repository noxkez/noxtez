import { encodeCsv } from "./csv";

const maxPart = 5_000_000;
const badZip = () => new Error("This Office file is damaged, encrypted, or not supported.");
type Entry = { method:number; size:number; offset:number; length:number; crc:number };
const crcTable = Uint32Array.from({length:256},(_,i)=>{
  for(let n=0;n<8;n++) i=(i>>>1)^((i&1)?0xedb88320:0);
  return i>>>0;
});
function crc32(data:Uint8Array){
  let crc=0xffffffff;
  for(const n of data) crc=(crc>>>8)^crcTable[(crc^n)&255];
  return (crc^0xffffffff)>>>0;
}
export function officeArchive(buffer:ArrayBuffer){
  const view=new DataView(buffer), bytes=new Uint8Array(buffer);
  const u16=(p:number)=>view.getUint16(p,true), u32=(p:number)=>view.getUint32(p,true);
  const readName=(p:number,n:number)=>new TextDecoder("utf-8",{fatal:true}).decode(bytes.subarray(p,p+n));
  if(bytes.length<22 || bytes.length>8_000_000) throw badZip();
  let end=bytes.length-22;
  while(end>=Math.max(0,bytes.length-65_557) && (u32(end)!==0x06054b50 || end+22+u16(end+20)!==bytes.length)) end--;
  if(end<Math.max(0,bytes.length-65_557)) throw badZip();
  const count=u16(end+10), start=u32(end+16);
  if(u16(end+4)||u16(end+6)||u16(end+8)!==count||count>2000||start+u32(end+12)!==end) throw badZip();
  const entries=new Map<string,Entry>();
  let p=start;
  for(let i=0;i<count;i++){
    if(p+46>end||u32(p)!==0x02014b50) throw badZip();
    const n=u16(p+28), offset=u32(p+42), length=u32(p+20), size=u32(p+24);
    const next=p+46+n+u16(p+30)+u16(p+32);
    if(!n||next>end||offset+30>start||u32(offset)!==0x04034b50) throw badZip();
    const name=readName(p+46,n), method=u16(p+10), flags=u16(p+8);
    const data=offset+30+u16(offset+26)+u16(offset+28);
    if(entries.has(name)||data+length>start||u16(offset+26)!==n||readName(offset+30,n)!==name||u16(offset+8)!==method||u16(offset+6)!==flags) throw badZip();
    if(flags&0x41) throw badZip();
    entries.set(name,{method,size,offset:data,length,crc:u32(p+16)});
    p=next;
  }
  if(p!==end||[...entries.keys()].some(name=>/vbaProject\.bin$/i.test(name))) throw badZip();
  let expanded=0;
  async function xml(name:string, partLimit=maxPart){
    const item=entries.get(name);
    if(!item) throw new Error("A required part of this Office file is missing.");
    if(item.size>partLimit || expanded+item.size>15_000_000) throw new Error("An expanded Office file section exceeds the safe processing limit.");
    expanded+=item.size;
    const packed=bytes.subarray(item.offset,item.offset+item.length);
    let out:Uint8Array;
    if(item.method===0) out=packed;
    else if(item.method===8){
      if(typeof DecompressionStream==="undefined") throw new Error("Use an up-to-date browser to open compressed Office files.");
      const input=new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
      out=new Uint8Array(item.size);
      let offset=0;
      try {
        for(;;){
          const {done,value}=await input.read();
          if(done)break;
          if(offset+value.length>out.length)throw badZip();
          out.set(value,offset);offset+=value.length;
        }
        if(offset!==out.length)throw badZip();
      }catch{
        void input.cancel().catch(()=>{});
        throw badZip();
      }
    }else throw badZip();
    if(out.length!==item.size||crc32(out)!==item.crc) throw badZip();
    const encoding=out[0]===255&&out[1]===254?"utf-16le":out[0]===254&&out[1]===255?"utf-16be":"utf-8";
    const text=new TextDecoder(encoding,{fatal:true}).decode(out);
    if(/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(text)) throw badZip();
    const root=new DOMParser().parseFromString(text,"application/xml").documentElement;
    if(root.localName==="parsererror"||root.getElementsByTagName("parsererror").length) throw badZip();
    return root;
  }
  return {has:(name:string)=>entries.has(name),xml};
}

const namespaces=(type:string)=>["http://schemas.openxmlformats.org/"+type+"/2006/main","http://purl.oclc.org/ooxml/"+type+"/main"];
const descendants=(node:Element,name:string)=>Array.from(node.getElementsByTagNameNS(node.namespaceURI,name));
const children=(node:Element,name:string)=>Array.from(node.children).filter(el=>el.namespaceURI===node.namespaceURI&&el.localName===name);
function requireRoot(node:Element, name:string,type:string){
  if(node.localName!==name||!namespaces(type).includes(node.namespaceURI ?? "")) throw badZip();
}
async function standardContent(zip:ReturnType<typeof officeArchive>,part:string,kind:string){
  const content=await zip.xml("[Content_Types].xml",500_000);
  const contentType="application/vnd.openxmlformats-officedocument."+kind;
  const parts=children(content,"Override");
  if(!parts.some(el=>el.getAttribute("PartName")==="/"+part&&el.getAttribute("ContentType")===contentType)||parts.some(el=>/macroenabled|vbaproject/i.test(el.getAttribute("ContentType")??""))) throw badZip();
}
export async function docxText(buffer:ArrayBuffer){
  const zip=officeArchive(buffer),part="word/document.xml";
  await standardContent(zip,part,"wordprocessingml.document.main+xml");
  const root=await zip.xml(part);
  requireRoot(root,"document","wordprocessingml");
  const body=children(root,"body")[0];
  if(!body) throw badZip();
  return descendants(body,"p").filter(p=>{
    for(let ancestor=p.parentElement;ancestor&&ancestor!==body;ancestor=ancestor.parentElement){
      if(ancestor.namespaceURI===body.namespaceURI&&["del","moveFrom","txbxContent"].includes(ancestor.localName))return false;
    }
    return true;
  }).map(p=>{
    const pieces:string[]=[];
    const iterator=p.ownerDocument.createTreeWalker(p,1,{acceptNode(node){
      const el=node as Element;
      if(el.namespaceURI!==p.namespaceURI)return 3;
      if(["p","del","moveFrom","txbxContent"].includes(el.localName))return 2;
      return 1;
    }});
    for(let node=iterator.nextNode();node;node=iterator.nextNode()){
      const el=node as Element;
      if(el.localName==="t")pieces.push(el.textContent??"");
      if(el.localName==="tab")pieces.push("\t");
      if(el.localName==="br"||el.localName==="cr")pieces.push("\n");
    }
    return pieces.join("");
  }).join("\n");
}
export type Sheet = { name:string; path:string };
export type SheetCell = { text:string; numeric?:boolean };
const relationshipNs=["http://schemas.openxmlformats.org/officeDocument/2006/relationships","http://purl.oclc.org/ooxml/officeDocument/relationships"];
function sheetPath(target:string){
  const path=target.startsWith("/")?target.slice(1):"xl/"+target;
  if(!/^xl\/worksheets\/[a-zA-Z0-9_.-]+\.xml$/i.test(path)) throw badZip();
  return path;
}
export async function xlsxBook(buffer:ArrayBuffer){
  const zip=officeArchive(buffer),part="xl/workbook.xml";
  await standardContent(zip,part,"spreadsheetml.sheet.main+xml");
  const book=await zip.xml(part,500_000);
  requireRoot(book,"workbook","spreadsheetml");
  const rels=await zip.xml("xl/_rels/workbook.xml.rels",500_000);
  const available=new Map(children(rels,"Relationship").filter(el=>el.getAttribute("TargetMode")!=="External"&&relationshipNs.some(ns=>el.getAttribute("Type")===ns+"/worksheet")).map(el=>[el.getAttribute("Id"),el.getAttribute("Target")??""]));
  const sheets:Sheet[]=descendants(book,"sheet").flatMap(el=>{
    const id=relationshipNs.map(ns=>el.getAttributeNS(ns,"id")).find(Boolean)??null;
    const target=available.get(id);
    return target?[{name:el.getAttribute("name")??"Worksheet",path:sheetPath(target)}]:[];
  });
  if(!sheets.length)throw new Error("No supported worksheets were found.");
  if(sheets.length>100)throw new Error("This workbook has more than 100 worksheets.");
  const rich=(parent:Element)=>[...Array.from(parent.children)].flatMap(el=>{
    if(el.namespaceURI!==parent.namespaceURI)return [];
    if(el.localName==="t")return [el.textContent??""];
    return el.localName==="r"?children(el,"t").map(t=>t.textContent??""):[];
  }).join("");
  const strings:string[]=[];
  if(zip.has("xl/sharedStrings.xml")){
    const table=await zip.xml("xl/sharedStrings.xml");
    requireRoot(table,"sst","spreadsheetml");
    for(const item of children(table,"si")) strings.push(rich(item));
  }
  return sheets.map(({name,path})=>({name,read:async()=>{
    // Per-sheet archive instance prevents repeated worksheet switching from consuming the budget.
    const root=await officeArchive(buffer).xml(path);
    requireRoot(root,"worksheet","spreadsheetml");
    const data=children(root,"sheetData")[0];
    if(!data)throw badZip();
    const rows=new Map<number,Map<number,SheetCell>>();
    let height=0,width=0,previous=0, characters=0;
    for(const row of children(data,"row")){
      const r=row.hasAttribute("r")?Number(row.getAttribute("r")):previous+1;
      if(!Number.isSafeInteger(r)||r<=previous)throw badZip();
      previous=r;
      let last=0;
      for(const cell of children(row,"c")){
        const ref=cell.getAttribute("r")??"";
        const match=/^([A-Z]{1,3})([1-9]\d*)$/u.exec(ref);
        if(ref&&(!match||Number(match[2])!==r))throw badZip();
        const c=match?Array.from(match[1]).reduce((sum,ch)=>sum*26+ch.charCodeAt(0)-64,0):last+1;
        if(c<=last)throw badZip();
        last=c;
        const type=cell.getAttribute("t")??"n", v=children(cell,"v")[0]?.textContent;
        let text=v??"", numeric=false;
        if(type==="s"){
          if(v==null||!/^\d+$/u.test(v)||strings[Number(v)]===undefined)throw badZip();
          text=strings[Number(v)];
        }else if(type==="inlineStr"){
          const el=children(cell,"is")[0];
          text=el?rich(el):"";
        }else if(type==="b"&&v!=null){
          if(v!=="0"&&v!=="1")throw badZip();
          text=v==="1"?"TRUE":"FALSE";
        }else if(type==="n"&&v!=null)numeric=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/iu.test(v);
        if(!text)continue;
        characters+=text.length;
        height=Math.max(height,r);width=Math.max(width,c);
        if(height>20_000||width>300||height*width>200_000||characters>5_000_000)throw new Error("This sheet exceeds the processing limit (20,000 rows, 300 columns, 200,000 cells, or 5 million characters).");
        if(!rows.has(r))rows.set(r,new Map());
        rows.get(r)!.set(c,{text,numeric});
      }
    }
    return Array.from({length:height},(_,r)=>Array.from({length:width},(_,c)=>rows.get(r+1)?.get(c+1)??{text:""}));
  }}));
}
export function sheetCsv(rows:SheetCell[][]){
  return encodeCsv(rows.map(row=>row.map(cell=>cell.numeric?{toString:()=>cell.text}:/^[\t\r\n]/u.test(cell.text)?"'"+cell.text:cell.text)),",",true);
}
