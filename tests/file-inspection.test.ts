import test from "node:test";
import assert from "node:assert/strict";
import {zipSync,strToU8} from "fflate";
import {getTool} from "../src/lib/catalog";
import {inspectFile,MAX_FILE_BYTES,supportsInspectedFile,validateFiles} from "../src/lib/files";

const file=(name:string,text:BlobPart,type="")=>new File([text],name,{type});
function packageFile(name:string,...entries:string[]){
  return file(name,new Uint8Array(zipSync(Object.fromEntries(entries.map(path=>[path,strToU8("<sample/>")])))));
}
test("recognizes Windows Excel MIME as regional CSV based on actual text",async()=>{
  const regional=file("europe.csv",'id;city\n001;"São; Paulo"\n002;Delhi',"application/vnd.ms-excel");
  const info=await inspectFile(regional);
  assert.equal(info.format,"CSV");
  assert.equal(info.delimiter,";");
  assert.equal(supportsInspectedFile(getTool("csv-delimiters")!,regional,info),true);
  assert.equal(supportsInspectedFile(getTool("csv-append")!,regional,info),true);
  assert.equal(supportsInspectedFile(getTool("csv-studio")!,regional,info),false);
  await assert.rejects(validateFiles(getTool("csv-studio")!,[regional]),/Delimiter Converter/);
  for(const [name,csv,delimiter] of [["normal.csv","name,city\nJae,Seoul",","],["column.csv","city\nDelhi",","],["emptytable.csv","city,zip",","],["regional-header.csv","city;zip",";"],["table.tsv","city\tzip\nDelhi\t110001","\t"]]){
    const result=await inspectFile(file(name,csv,"application/vnd.ms-excel"));
    assert.equal(result.format,"CSV",name);
    assert.equal(result.delimiter,delimiter,name);
  }
});
test("identifies Excel and Word from archive directories, not misleading suffixes or MIME",async()=>{
  assert.equal((await inspectFile(packageFile("data.csv","[Content_Types].xml","xl/workbook.xml"))).format,"XLSX");
  assert.equal((await inspectFile(packageFile("document.docx","[Content_Types].xml","word/document.xml"))).format,"DOCX");
  assert.equal((await inspectFile(packageFile("archive.zip","readme.md"))).format,"ZIP");
  assert.equal((await inspectFile(packageFile("fake.docx","readme.md"))).issue,"invalid");
  assert.equal((await inspectFile(packageFile("macros.xlsx","[Content_Types].xml","xl/workbook.xml","xl/vbaProject.bin"))).issue,"unsupported");
  const legacy=file("legacy.doc",new Uint8Array([0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1]));
  assert.match((await inspectFile(legacy)).label,/Legacy Word/);
});
test("distinguishes HTML code, malformed examples, unknown formats, limits and encoding",async()=>{
  assert.equal((await inspectFile(file("bg3d.html","<!doctype html><script>\n%PDF-1.5\n</script>"))).format,"HTML");
  assert.equal((await inspectFile(file("bad.csv","a,b\n1"))).issue,"invalid");
  assert.equal((await inspectFile(file("bad.csv",'a,b\n"open'))).issue,"invalid");
  assert.equal((await inspectFile(file("bad.pdf","not PDF"))).issue,"invalid");
  assert.equal((await inspectFile(file("bad.json","{invalid}"))).issue,"invalid");
  assert.equal((await inspectFile(file("none.abcd","this type isn't listed"))).issue,"unsupported");
  assert.equal((await inspectFile(file("empty.csv",""))).issue,"empty");
  assert.equal((await inspectFile(file("large.csv",new Uint8Array(MAX_FILE_BYTES+1)))).issue,"oversize");
  assert.match((await inspectFile(file("excel-utf16.csv",new Uint8Array([0xff,0xfe,0x61,0])))).label,/UTF-16.*UTF-8/);
});
test("routes MP3, FLAC, typed or untyped WebM audio, AAC and branded QuickTime without trusting an extension alone",async()=>{
  const ebml=(codec:string)=>new Uint8Array([0x1a,0x45,0xdf,0xa3,...new TextEncoder().encode("webm "+codec)]);
  const adts=Uint8Array.from([0xff,0xf1,0x50,0x80,0x01,0x3f,0xfc,1,2]);
  const aac=new Uint8Array([...adts,...adts]);
  const quicktime=new Uint8Array([0,0,0,20,...new TextEncoder().encode("ftypqt  "),0,0,0,0,0,0,0,0]);
  const examples = [
    [file("song.mp3","ID3"),"MP3 audio","audio-trim"],
    [file("song.flac","fLaC"),"FLAC audio","audio-trim"],
    [file("song.weba",ebml("A_OPUS")),"WebM audio","audio-trim"],
    [file("clip.weba",ebml("V_VP9"),"audio/webm"),"WebM video","video-frame"],
    [file("song.aac",aac),"AAC audio","audio-trim"],
    [file("clip.mov",quicktime),"QuickTime video","video-frame"],
  ] as const;
  for(const [sample,label,route] of examples){
    assert.equal((await inspectFile(sample)).label,label);
    await validateFiles(getTool(route)!,[sample]);
  }
  assert.equal((await inspectFile(file("fake.aac",adts))).format,null);
  assert.equal((await inspectFile(file("fake.mov","not a video","video/quicktime"))).format,null);
});
