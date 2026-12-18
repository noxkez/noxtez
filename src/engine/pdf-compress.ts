import {PDFArray,PDFDict,PDFDocument,PDFName,PDFRawStream,type PDFObject} from "pdf-lib";

const maxFileBytes=25_000_000;
const maxPages=80;
const name=PDFName.of;
const readOptions={throwOnInvalidObject:true,updateMetadata:false};
type RepSt={status:"unsupported"|"not-smaller"|"not-verified"}|{status:"compressed";bytes:Uint8Array};

function equalBytes(a:Uint8Array,b:Uint8Array){
  if(a.length!==b.length)return false;
  for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;
  return true;
}

function equalObject(a:PDFObject|undefined,b:PDFObject|undefined):boolean{
  if(!a||!b)return a===b;
  if(a instanceof PDFRawStream||b instanceof PDFRawStream)
    return a instanceof PDFRawStream&&b instanceof PDFRawStream&&
      equalObject(a.dict,b.dict)&&equalBytes(a.getContents(),b.getContents());
  const length=a.sizeInBytes();
  if(length!==b.sizeInBytes())return false;
  const first=new Uint8Array(length),second=new Uint8Array(length);
  const firstLength=a.copyBytesInto(first,0),secondLength=b.copyBytesInto(second,0);
  return firstLength===length&&secondLength===length&&equalBytes(first,second);
}

function hasProtectedObjects(doc:PDFDocument){
  const checked=new Set<PDFObject>();
  const todo=doc.context.enumerateIndirectObjects().map(([,obj])=>obj);
  while(todo.length){
    const obj=todo.pop()!;
    if(checked.has(obj))continue;
    checked.add(obj);
    if(obj instanceof PDFRawStream)todo.push(obj.dict);
    else if(obj instanceof PDFArray)for(let i=0;i<obj.size();i++)todo.push(obj.get(i));
    else if(obj instanceof PDFDict){
      if(obj.has(name("ByteRange"))||obj.has(name("Perms"))||obj.has(name("Linearized"))||
        obj.get(name("Type"))===name("Sig")||obj.get(name("FT"))===name("Sig")||obj.has(name("XFA")))return true;
      for(const [,value] of obj.entries())todo.push(value);
    }
  }
  return false;
}

function equivalent(original:PDFDocument,candidate:PDFDocument){
  if(original.getPageCount()!==candidate.getPageCount())return false;
  for(const key of ["Root","Info","ID","Encrypt"] as const)
    if(!equalObject(original.context.trailerInfo[key],candidate.context.trailerInfo[key]))return false;
  const a=original.context.enumerateIndirectObjects();
  const b=candidate.context.enumerateIndirectObjects();
  if(a.length!==b.length)return false;
  for(let i=0;i<a.length;i++)
    if(a[i][0].tag!==b[i][0].tag||!equalObject(a[i][1],b[i][1]))return false;
  return true;
}

async function tryRepack(input:Uint8Array):Promise<RepSt>{
  // PDF-lib reserializes objects rather than retaining the original signed bytes,
  // historical incremental revisions, XFA, or hybrid cross-reference structures.
  const file=new TextDecoder("latin1").decode(input);
  if(!/^%PDF-1\.[0-7](?:\r|\n)/.test(file)||/\/(?:Prev|XRefStm)(?=[\s()[\]<>/%]|$)/.test(file))return {status:"unsupported"};
  const doc=await PDFDocument.load(input,readOptions);
  if(doc.getPageCount()<1||doc.getPageCount()>maxPages||hasProtectedObjects(doc))return {status:"unsupported"};
  const bytes=await doc.save({useObjectStreams:true,updateFieldAppearances:false,addDefaultPage:false});
  return bytes.byteLength<input.byteLength?{status:"compressed",bytes}:{status:"not-smaller"};
}

export async function repackPdf(input:Uint8Array):Promise<RepSt>{
  if(!input.byteLength||input.byteLength>maxFileBytes)return {status:"unsupported"};
  try{
    const result=await tryRepack(input);
    if(result.status!=="compressed")return result;
    // Reopen the untouched source and the candidate, then compare every parsed
    // object and stream, including content, form fields and action annotations.
    const original=await PDFDocument.load(input,readOptions);
    const candidate=await PDFDocument.load(result.bytes,readOptions);
    return equivalent(original,candidate)?result:{status:"not-verified"};
  }catch{
    return {status:"not-verified"};
  }
}
