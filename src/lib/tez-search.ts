import { searchTools,toolPath,type Tool } from "./catalog";

export type Recommendation = { id:string;title:string;description:string;url:string;guide:string;formats:string;output:string };
export type TezReply = { source:"registry"|"unavailable"|"provider"; text:string; recommendations:Recommendation[] };
const likelyTool = /\b(?:noxtez|tools?|convert|compress|merge|split|rotate|resize|formatter?|format|encode|decode|calculate|generate|invoice|receipt|sign|picker|barcode|calculator|yaml|jwt|regex|tax|checksum|hash|csv|json|pdfs?|png|jpe?g|webp|uuid|timestamp|base64|qr code|password|profit margin|break.?even|emi|percentage|word count|characters?|slug|duplicate lines)\b/iu;
const unsupported = /\b(?:word documents?|docx|pptx?|xlsx?|mp[34]|mkv|wav|zip|ocr|videos?|audio|pdfs? to (?:images?|png|jpe?g|webp|word|csv|json|text)|extract (?:pdf )?(?:text|images)|images? to (?:csv|json)|(?:compress|shrink) (?:a |my |the )?pdfs?|unlock|decrypt|recover password|xml|tokeniz(?:e|ation))\b/iu;
const follow = /^(?:and |ok[,.]?\s*)?(?:how (?:do|can|should) (?:i|you) (?:do|use) (?:it|that|this)|what (?:about|are) (?:the )?(?:limits|formats)|what formats are supported|what does (?:it|that) support|show me (?:the )?steps)\b/iu;
const comparisons = /\b(?:compare|difference between|versus|vs\.?)\b/iu;
const connector = /\b(?:and then|then|followed by|after that)\b/iu;
const pair = /\b(json|csv|png|webp|jpe?g)\s+(?:to|into)\s+(json|csv|png|webp|jpe?g)\b/iu;
const formatLabel = (tool:Tool) => tool.formats?.join(", ") ?? (tool.input === "file" ? "Any file" : tool.input === "text" ? "Text" : "Settings");
const recommendation = (tool:Tool):Recommendation => ({
  id:tool.id,title:tool.title,description:tool.description,url:toolPath(tool.id),guide:tool.guide,
  formats:formatLabel(tool),output:tool.output ?? "Text or result table"
});
function match(query:string,list:Tool[]) {
  const exact=list.find(t=>t.title.toLowerCase()===query.trim().toLowerCase());
  if(exact)return exact;
  const named=list.filter(t=>t.title.length>=6 && query.toLowerCase().includes(t.title.toLowerCase())).sort((a,b)=>b.title.length-a.title.length)[0];
  if(named?.studio)return named;
  const quick=[[/compress (?:a |my |the )?pdfs?/i,"pdf-compress"],[/hex colo[u]?r|pick a colo[u]?r/i,"hex-color-picker"],[/sign (?:a |my |the )?pdf/i,"pdf-sign"],[/invoice/i,"invoice-maker"],[/receipt/i,"receipt-maker"],[/pdf to (?:image|jpg|jpeg)/i,"pdf-to-images"],[/extract (?:pdf )?text|pdf to text/i,"pdf-to-text"]] as const;
  for(const [pattern,id] of quick)if(pattern.test(query))return list.find(t=>t.id===id);
  if (/\btext (?:to|into) zip\b/i.test(query))return list.find(t=>t.id==="text-zip");
  if (unsupported.test(query)) return undefined;
  const direction = query.toLowerCase().match(pair);
  if (direction) {
    const [,from,to] = direction;
    if (from === "json" && to === "csv") return list.find(tool => tool.id === "json-to-csv");
    if (from === "csv" && to === "json") return list.find(tool => tool.id === "csv-to-json");
    if (["json","csv"].includes(from) || ["json","csv"].includes(to)) return undefined;
    return list.find(tool => tool.id === "image-convert");
  }
  const choices = searchTools(query,list,5);
  const normalized = query.toLowerCase();
  if (/\b(?:barcode|ean|upc)\b/u.test(normalized) && !/\bqr\b/u.test(normalized)) return choices.find(t=>t.category==="barcodes");
  if (/\b(?:invoice|quotation|receipt|invoice pdf)\b/u.test(normalized)) return undefined;
  if (/\bpdfs?\b/u.test(normalized)) return choices.find(choice => choice.category === "pdf");
  if (/\bjson\b/u.test(normalized)) return choices.find(choice => choice.formats?.includes("JSON") || choice.output === "JSON" && choice.category === "data");
  if (/\bcsv\b/u.test(normalized)) return choices.find(choice => choice.formats?.includes("CSV") || choice.output === "CSV");
  return choices[0];
}
export function toolReply(query:string,list:Tool[],previousUser = ""):TezReply|null {
  const followup = follow.test(query) && previousUser;
  const subject = followup || query;
  if (!likelyTool.test(subject) && !list.some(t=>subject.toLowerCase().includes(t.title.toLowerCase()))) return null;
  const pieces = subject.split(connector);
  if (comparisons.test(subject)) {
    const comparison = subject.replace(/^.*?\b(?:compare|difference between)\s+/iu,"").split(/\s+(?:versus|vs\.?|and)\s+/iu);
    if (comparison.length === 2) pieces.splice(0,pieces.length,...comparison);
  }
  const found = [...new Map(pieces.slice(0,4).flatMap(piece => {
    const tool = match(piece,list);
    return tool ? [[tool.id,tool] as const] : [];
  })).values()];
  if (!found.length) {
    const alternatives = /\bpdfs?\b/iu.test(subject) ? list.filter(tool => tool.category === "pdf").slice(0,2) : [];
    return { source:"unavailable",text:"The catalog has no enabled tool for that request. Try a different task or browse all available tools.",recommendations:alternatives.map(recommendation) };
  }
  const text = found.map((tool,index) =>
    (found.length > 1 ? (index + 1) + ". " : "") + "**" + tool.title + "**\n\n" + tool.guide +
    "\n\nInput: " + formatLabel(tool) + " · Output: " + (tool.output ?? "Text or result table") +
    (tool.input === "file" ? " · " + (tool.maxBytes / 1_000_000) + " MB per file" : "")
  ).join("\n\n");
  return { source:"registry",text:text + (pieces.length > found.length ? "\n\nOne or more requested steps have no verified match in the catalog." : ""),recommendations:found.map(recommendation) };
}

