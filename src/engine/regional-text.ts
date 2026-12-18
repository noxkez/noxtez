const scriptPatterns=[
  ["Telugu",/\p{Script=Telugu}/u],["Kannada",/\p{Script=Kannada}/u],
  ["Devanagari",/\p{Script=Devanagari}/u],["Tamil",/\p{Script=Tamil}/u],["Latin",/\p{Script=Latin}/u]
] as const;
const hidden=new Map<number,string>([
  [0x00a0,"Non-breaking space"],[0x00ad,"Soft hyphen"],[0x061c,"Arabic letter mark"],
  [0x200b,"Zero-width space"],[0x200c,"Zero-width non-joiner"],[0x200d,"Zero-width joiner"],
  [0x200e,"Left-to-right mark"],[0x200f,"Right-to-left mark"],
  [0x202a,"Left-to-right embedding"],[0x202b,"Right-to-left embedding"],[0x202c,"Pop directional formatting"],
  [0x202d,"Left-to-right override"],[0x202e,"Right-to-left override"],[0x202f,"Narrow non-breaking space"],
  [0x2060,"Word joiner"],[0x2066,"Left-to-right isolate"],[0x2067,"Right-to-left isolate"],
  [0x2068,"First strong isolate"],[0x2069,"Pop directional isolate"],[0xfeff,"Byte-order mark or zero-width no-break space"],
  [0xfffd,"Replacement character"],[0x0000,"Null character"]
]);
const checkLetter=/[\p{L}\p{M}]/u, common=/[\p{Script=Common}\p{Script=Inherited}]/u;
const maxLength=20_000,maxRows=200;
export const regionalTextLimit=maxLength;
export function inspectRegionalText(input:string){
  if(input.length>maxLength)throw Error("Use 20,000 UTF-16 units or less.");
  const counts=new Map<string,number>();
  const markings:{line:number;column:number;code:string;description:string}[]=[];
  let lines=1,column=0,found=0,previousCR=false;
  for(const char of input){
    if(char==="\r"||char==="\n"){
      if(char==="\r"||!previousCR)lines++;
      column=0;previousCR=char==="\r";continue;
    }
    previousCR=false;column++;
    const point=char.codePointAt(0)!;
    let description=hidden.get(point);
    if(point>=0xd800&&point<=0xdfff)description="Unpaired UTF-16 surrogate";
    if(description){
      found++;
      if(markings.length<maxRows)markings.push({line:lines,column,code:"U+"+point.toString(16).toUpperCase().padStart(4,"0"),description});
    }
    if(!checkLetter.test(char)||common.test(char))continue;
    const label=scriptPatterns.find(([,pattern])=>pattern.test(char))?.[0]??"Other script";
    counts.set(label,(counts.get(label)??0)+1);
  }
  const normalized=input.normalize("NFC");
  return {scripts:[...counts].map(([script,count])=>({script,count})).sort((a,b)=>b.count-a.count||a.script.localeCompare(b.script)),
    normalized,changed:normalized!==input,markings,found};
}
