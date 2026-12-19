import type { Format, Tool } from "./catalog";
import {parseDelimitedRows,type CsvDelimiter} from "../engine/csv";
import {regionalCsvTools} from "./file-format-spec";
export {toolFileFormatSpec} from "./file-format-spec";

export const MAX_FILE_BYTES = 25_000_000;
export const MAX_BATCH_BYTES = 70_000_000;
export type FileInspection = {
  format: Format | null;
  label: string;
  issue?: "empty" | "oversize" | "encoding" | "invalid" | "unsupported" | "unreadable";
  delimiter?: CsvDelimiter;
  pdfVersion?: string;
};
const found = (format:Format,label:string=format):FileInspection => ({format,label});
const failed = (issue:NonNullable<FileInspection["issue"]>,label:string):FileInspection => ({format:null,issue,label});
const extensions:Record<string,string> = {pdf:"PDF",png:"PNG",jpg:"JPEG",jpeg:"JPEG",webp:"WebP",xlsx:"Excel workbook (XLSX)",xls:"Excel workbook (XLS)",docx:"Word document (DOCX)",doc:"Word document (DOC)",zip:"ZIP",csv:"CSV",tsv:"TSV",psv:"Pipe-delimited text",html:"HTML",htm:"HTML",json:"JSON",srt:"SubRip captions",vtt:"WebVTT captions"};
const textExtension = new Set(["txt","md","log","jsonl","yaml","yml"]);
async function inspectZip(file:File):Promise<FileInspection> {
  // Read filenames from the bounded central directory. Do not inflate entries to classify an upload.
  const tailStart=Math.max(0,file.size-65_557);
  const bytes=new Uint8Array(await file.slice(tailStart).arrayBuffer());
  const tail=new DataView(bytes.buffer);
  for(let pos=bytes.length-22;pos>=0;pos--){
    if(tail.getUint32(pos,true)!==0x06054b50 || pos+22+tail.getUint16(pos+20,true)!==bytes.length)continue;
    const entries=tail.getUint16(pos+10,true), length=tail.getUint32(pos+12,true), start=tail.getUint32(pos+16,true);
    if(tail.getUint16(pos+4,true)!==0 || tail.getUint16(pos+6,true)!==0 || tail.getUint16(pos+8,true)!==entries || start+length!==tailStart+pos)
      return failed("invalid","Invalid or split ZIP package");
    if(entries>10_000||length>2_000_000)return failed("unsupported","ZIP directory exceeds the local inspection limit");
    const cd=new DataView(await file.slice(start,start+length).arrayBuffer());
    const names=new Set<string>();
    const decoder=new TextDecoder();
    let p=0;
    for(let i=0;i<entries;i++){
      if(p+46>cd.byteLength||cd.getUint32(p,true)!==0x02014b50)return failed("invalid","Invalid ZIP directory");
      const filename=cd.getUint16(p+28,true);
      const next=p+46+filename+cd.getUint16(p+30,true)+cd.getUint16(p+32,true);
      if(next>cd.byteLength)return failed("invalid","Truncated ZIP directory");
      names.add(decoder.decode(new Uint8Array(cd.buffer,p+46,filename)));
      p=next;
    }
    if(names.has("[Content_Types].xml")&&names.has("xl/workbook.xml")){
      if(names.has("xl/vbaProject.bin")||/\.xlsm$/i.test(file.name))return failed("unsupported","Macro-enabled Excel workbooks are not supported");
      return found("XLSX","Excel workbook (XLSX)");
    }
    if(names.has("[Content_Types].xml")&&names.has("word/document.xml")){
      if(names.has("word/vbaProject.bin")||/\.docm$/i.test(file.name))return failed("unsupported","Macro-enabled Word documents are not supported");
      return found("DOCX","Word document (DOCX)");
    }
    if(/\.(xlsx|docx)$/i.test(file.name))return failed("invalid","Office document contents could not be found");
    return found("ZIP","ZIP archive");
  }
  return failed("invalid","Invalid or incomplete ZIP file");
}
function detectCsv(text:string,partial:boolean,expected?:CsvDelimiter,allowHeaderOnly=false):CsvDelimiter|undefined {
  const options:CsvDelimiter[]=expected?[expected]:[",",";","\t","|"];
  let best:CsvDelimiter|undefined, width=0;
  let sample=text;
  if(partial){
    const end=Math.max(text.lastIndexOf("\n"),text.lastIndexOf("\r"));
    if(end<0)return expected;
    sample=text.slice(0,end);
  }
  for(const delimiter of options){
    try{
      let rows:string[][];
      try{rows=parseDelimitedRows(sample,delimiter);}
      catch(e){
        // The bounded prefix can stop inside a valid multiline quoted record.
        if(!partial)throw e;
        const end=Math.max(sample.lastIndexOf("\n"),sample.lastIndexOf("\r"));
        if(end<0)continue;
        rows=parseDelimitedRows(sample.slice(0,end),delimiter);
      }
      const [head,...body]=rows;
      if(!head || !head.some(cell=>cell.trim()) || body.some(row=>row.length!==head.length))continue;
      if(head.length>1 && (body.length>0||expected||allowHeaderOnly)&&head.length>width){best=delimiter;width=head.length;}
      else if(expected && head.length===1 && !best){best=delimiter;width=1;}
    }catch { /* The application will explain invalid formats, not guess from MIME alone. */ }
  }
  return best;
}
function adtsFrameLength(bytes:Uint8Array,offset:number) {
  if(offset+7>bytes.length || bytes[offset]!==0xff || (bytes[offset+1]&0xf6)!==0xf0 || ((bytes[offset+2]>>2)&0xf)>12)return 0;
  const length=((bytes[offset+3]&3)<<11)|(bytes[offset+4]<<3)|(bytes[offset+5]>>5);
  return length>((bytes[offset+1]&1)===1?7:9)?length:0;
}
export async function inspectFile(file: File): Promise<FileInspection> {
  if(!file.size)return failed("empty","Empty file");
  if(file.size>MAX_FILE_BYTES)return failed("oversize","Over "+fileSize(MAX_FILE_BYTES)+" file limit");
  const extension=file.name.match(/\.([^./\\]+)$/)?.[1].toLowerCase()??"";
  const mime=file.type.toLowerCase().split(";")[0];
  try{
    const prefix=new Uint8Array(await file.slice(0,8192).arrayBuffer());
    const starts=(...bytes:number[])=>bytes.every((value,index)=>prefix[index]===value);
    const ascii=(start:number,end:number)=>String.fromCharCode(...prefix.subarray(start,end));
    const pdfHeader=ascii(0,16).match(/^%PDF-(\d\.\d)(?=[\t \r\n]|$)/);
    if(pdfHeader)return {...found("PDF"),pdfVersion:pdfHeader[1]};
    const rough=new TextDecoder().decode(prefix);
    if(starts(0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a))return found("PNG");
    if(starts(0xff,0xd8,0xff))return found("JPEG");
    if(ascii(0,4)==="RIFF"&&ascii(8,12)==="WEBP")return found("WebP");
    if(starts(0x50,0x4b,0x03,0x04)||starts(0x50,0x4b,0x05,0x06))return await inspectZip(file);
    if(starts(0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1))
      return failed("unsupported",extension==="xls"?"Legacy Excel (XLS). Save as XLSX or UTF-8 CSV.":extension==="doc"?"Legacy Word (DOC). Save as DOCX.":"Legacy or encrypted Office file. Save an unencrypted XLSX or DOCX.");
    if(ascii(0,4)==="RIFF"&&ascii(8,12)==="WAVE")return found("AUDIO","WAV audio");
    if(rough.startsWith("fLaC"))return found("AUDIO","FLAC audio");
    if(rough.startsWith("ID3"))return found("AUDIO","MP3 audio");
    // ADTS AAC resembles MPEG audio at the sync word. Require two coherent
    // frame headers and an AAC hint before selecting the browser AAC decoder.
    if(extension==="aac"||mime==="audio/aac"||mime==="audio/aacp"){
      const first=adtsFrameLength(prefix,0);
      const second=first&&adtsFrameLength(prefix,first);
      if(first&&second&&first+second<=file.size&&(prefix[2]&0xfc)===(prefix[first+2]&0xfc))
        return found("AUDIO","AAC audio");
    }
    if((mime==="audio/mpeg"||extension==="mp3")&&prefix[0]===0xff&&(prefix[1]&0xe0)===0xe0)
      return found("AUDIO","MP3 audio");
    if(rough.startsWith("OggS"))return rough.includes("theora")?found("VIDEO","Ogg video"):found("AUDIO","Ogg audio");
    if(ascii(4,8)==="ftyp"&&prefix.length>=12){
      if(ascii(8,12)==="qt  ")return found("VIDEO","QuickTime video");
      return /^(m4a|aac)$/i.test(extension)||mime.startsWith("audio/")?found("AUDIO","MP4 audio"):found("VIDEO","MP4 video");
    }
    if(starts(0x1a,0x45,0xdf,0xa3)&&rough.includes("webm")){
      // Positive codec markers take precedence over misleading OS MIME data.
      const hasVideo = rough.includes("V_VP8") || rough.includes("V_VP9") || rough.includes("V_AV1");
      return !hasVideo&&(mime.startsWith("audio/")||extension==="weba")?found("AUDIO","WebM audio"):found("VIDEO","WebM video");
    }
    if(["pdf","png","jpg","jpeg","webp","xlsx","docx","zip"].includes(extension))
      return failed("invalid","Does not match a valid "+extensions[extension]+" file");
    if(["xls","doc","xlsm","docm"].includes(extension))
      return failed("unsupported","This Office format is not supported. Save as XLSX or DOCX.");
    if(starts(0xff,0xfe)||starts(0xfe,0xff))
      return failed("encoding","UTF-16 is not supported. Save as UTF-8.");
    const maybeText=extension in extensions||textExtension.has(extension)||/^text\//.test(mime)||mime==="application/vnd.ms-excel"||mime==="application/json"||!extension;
    if(prefix.includes(0)||/[\u0001-\u0008\u000B\u000C\u000E-\u001F]/u.test(rough))
      return failed(maybeText?"encoding":"unsupported",maybeText?"Binary or non-UTF-8 text. Save as UTF-8.":"Unsupported file type");
    const partial=file.size>prefix.length;
    let text:string;
    try{text=new TextDecoder("utf-8",{fatal:true}).decode(prefix,{stream:partial});}
    catch{return failed(maybeText?"encoding":"unsupported",maybeText?"Text is not UTF-8. Save as UTF-8.":"Unsupported file type");}
    if(/^WEBVTT(?:[ \t\r\n]|$)/.test(text))return found("VTT","WebVTT captions");
    if(extension==="vtt"||mime==="text/vtt")return failed("invalid","No WebVTT header was found");
    if(extension==="srt"){
      if(/^\s*(?:\d+\s*\r?\n)?\s*\d{2,}:[0-5]\d:[0-5]\d,\d{3}\s*-->\s*\d{2,}:[0-5]\d:[0-5]\d,\d{3}/.test(text))return found("SRT","SubRip captions");
      return failed("invalid","No SubRip cue was found");
    }
    const looksHtml=/^\s*(?:(?:<!--[\s\S]*?-->\s*)*)(?:<!doctype\s+html\b|<(?:html|head|body|main|article|section|div|p|style|script|meta|title|link|header|footer|span|table|form|ul|ol|h[1-6])\b)/i.test(text);
    if(extension==="html"||extension==="htm"||mime==="text/html"||looksHtml){
      if(!looksHtml&&!/<[a-z][\w:-]*(?:\s[^<>]*|\/?)>/iu.test(text))return failed("invalid","No HTML markup was found");
      return found("HTML");
    }
    if(extension==="json"||mime==="application/json"){
      try { if(!partial)JSON.parse(text); }
      catch {return failed("invalid","This file is not valid JSON");}
      return found("JSON");
    }
    const csvHint=["csv","tsv","psv"].includes(extension)||["text/csv","application/csv","text/tab-separated-values"].includes(mime);
    if(csvHint||mime==="application/vnd.ms-excel"){
      const explicit=extension==="tsv"||mime==="text/tab-separated-values"?"\t":extension==="psv"?"|":undefined;
      const delimiter=detectCsv(text,partial,explicit,csvHint)??(!explicit&&csvHint&&(!partial||/[\r\n]/.test(text))?detectCsv(text,partial,","):undefined);
      if(!delimiter){
        if(partial&&csvHint&&!explicit)return found("CSV","CSV (separator not confirmed)");
        return failed("invalid","No consistent delimited records were found");
      }
      return {...found("CSV",delimiter==="\t"?"TSV (tab-delimited)":delimiter===";"?"CSV (semicolon-delimited)":delimiter==="|"?"Pipe-delimited table":"CSV"),delimiter};
    }
    if(textExtension.has(extension)||mime==="text/plain")return found("TEXT","Text");
    return failed("unsupported","Unsupported file type");
  }catch {return failed("unreadable","Could not read this file");}
}
export async function readUtf8File(file:File):Promise<string> {
  const bytes=await file.arrayBuffer();
  try{return new TextDecoder("utf-8",{fatal:true}).decode(bytes);}
  catch{throw new Error("This file is not valid UTF-8. Save it as UTF-8 and try again.");}
}
export async function detectFile(file: File): Promise<Format | null> {
  return (await inspectFile(file)).format;
}
export function compatibleTools(list: Tool[], format: Format, bytes: number) {
  return list.filter(tool => tool.formats?.includes(format) && tool.maxBytes >= bytes);
}
export function supportsInspectedFile(tool:Tool, file:File, inspected:FileInspection){
  if(!inspected.format||file.size>tool.maxBytes||!tool.formats?.includes(inspected.format))return false;
  if(inspected.format!=="CSV"||inspected.delimiter===",")return true;
  return inspected.delimiter?regionalCsvTools.has(tool.id):tool.id==="csv-delimiters";
}
export async function validateFiles(tool: Tool, files: File[]) {
  if (!files.length) throw new Error("Choose a file to continue.");
  if (files.length > (tool.maxFiles ?? 1)) throw new Error("This tool accepts up to " + (tool.maxFiles ?? 1) + " file(s).");
  if (files.some(file => !file.size || file.size > tool.maxBytes)) throw new Error("Each file must be nonempty and within the stated size limit.");
  const batchLimit = tool.maxInputBatchBytes ?? MAX_BATCH_BYTES;
  if (files.reduce((total,file) => total + file.size, 0) > batchLimit) throw new Error("Keep the combined batch within " + fileSize(batchLimit) + ".");
  if (tool.formats) {
    for (const file of files) {
      const inspected=await inspectFile(file);
      if(!supportsInspectedFile(tool,file,inspected)){
        const reason=inspected.issue?inspected.label:inspected.format==="CSV"&&inspected.delimiter!==","?"This tool needs comma-delimited CSV. Use CSV Delimiter Converter first.":"Not a supported file format.";
        throw new Error(file.name + ": " + reason);
      }
    }
  }
}

let staged: { id: string; files: File[] } | undefined;
export function stageFiles(id: string, files: File[]) { staged = { id, files }; }
export function takeFiles(id: string) {
  if (staged?.id !== id) return [];
  const files = staged.files;
  staged = undefined;
  return files;
}
export function fileSize(bytes: number) {
  if (bytes < 1000) return bytes + " B";
  if (bytes < 1_000_000) return (bytes / 1000).toFixed(1) + " KB";
  return (bytes / 1_000_000).toFixed(1) + " MB";
}
