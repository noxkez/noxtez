import { encodeCsv, parseCsv, type CsvDelimiter } from "./csv";

export const AI_LOG_MAX_BYTES=512_000;
export const AI_LOG_MAX_ROWS=3_000;
export type LogFormat="csv"|"json"|"jsonl";
export type LogOptions={delimiter?:CsvDelimiter;from?:string;to?:string;model?:string;status?:"ok"|"error"|"unknown"};
export type LogGroup="day-model"|"day"|"model";
const REQUIRED=["timestamp","model","inputTokens","outputTokens"] as const;
type Row={day:string;model:string;inputTokens:number;outputTokens:number;latencyMs:number|null;failed:boolean|null;microUsd:number|null};
type Stats={requests:number;inputTokens:number;outputTokens:number;knownStatus:number;failed:number;latencies:number[];knownCost:number;microUsd:bigint};

function asObject(value:unknown,label:string):Record<string,unknown>{
  if(!value||typeof value!=="object"||Array.isArray(value))throw new Error(label+" must be an object.");
  return value as Record<string,unknown>;
}
function integer(value:unknown, label:string, max:number, optional=false) {
  if(optional&&(value===undefined||value===null||value===""))return null;
  const numeric=typeof value==="string"&&/^\d+$/.test(value.trim())?Number(value):value;
  if(typeof numeric!=="number"||!Number.isSafeInteger(numeric)||numeric<0||numeric>max)throw new Error(label+" must be a whole number from 0 to "+max+".");
  return numeric;
}
function utcDay(value:unknown,label:string){
  if(typeof value!=="string")throw new Error(label+" must be an ISO date or timestamp.");
  const text=value.trim(), iso=/^(\d{4}-\d{2}-\d{2})(?:T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:0\d|1[0-4]):[0-5]\d))?$/.exec(text);
  if(iso){
    const midnight=new Date(iso[1]+"T00:00:00.000Z"), date=new Date(text);
    if(Number.isFinite(midnight.getTime())&&midnight.toISOString().slice(0,10)===iso[1]&&Number.isFinite(date.getTime())&&date.getUTCFullYear()>=0&&date.getUTCFullYear()<10_000)return date.toISOString().slice(0,10);
  }
  throw new Error(label+" must be a valid YYYY-MM-DD date or ISO timestamp with Z or an offset.");
}
function money(value:unknown,label:string){
  if(value===undefined||value===null||value==="")return null;
  if(typeof value==="number"&&(value<0||!Number.isFinite(value)))throw new Error(label+" must be a nonnegative USD amount.");
  const text=(typeof value==="string"||typeof value==="number")?String(value).trim():"";
  if(!/^\d{1,7}(?:\.\d{1,6})?$/.test(text))throw new Error(label+" must be a nonnegative USD decimal with at most 6 decimal places and 7 whole digits.");
  const [major,minor=""]=text.split(".");
  return Number(major)*1_000_000+Number(minor.padEnd(6,"0"));
}
export function formatLogUsd(microUsd:bigint){
  return (microUsd/1_000_000n).toString()+"."+(microUsd%1_000_000n).toString().padStart(6,"0");
}
function readRow(input:unknown,label:string):Row{
  const row=asObject(input,label);
  const model=typeof row.model==="string"?row.model.trim():"";
  if(!model||model.length>120||/[\u0000-\u001F\u007F]/u.test(model))throw new Error(label+" model must contain 1–120 characters, without control characters.");
  const status=row.status;
  if(status!==undefined&&status!==null&&status!==""&&status!=="ok"&&status!=="error")throw new Error(label+" status must be ok, error or omitted.");
  return {day:utcDay(row.timestamp,label+" timestamp"),model,inputTokens:integer(row.inputTokens,label+" inputTokens",1_000_000_000)!,
    outputTokens:integer(row.outputTokens,label+" outputTokens",1_000_000_000)!,latencyMs:integer(row.latencyMs,label+" latencyMs",86_400_000,true),
    failed:status==="ok"?false:status==="error"?true:null,microUsd:money(row.costUsd,label+" costUsd")};
}
const fresh=():Stats=>({requests:0,inputTokens:0,outputTokens:0,knownStatus:0,failed:0,latencies:[],knownCost:0,microUsd:0n});
function add(s:Stats,row:Row){
  s.requests++;s.inputTokens+=row.inputTokens;s.outputTokens+=row.outputTokens;
  if(row.failed!==null){s.knownStatus++;if(row.failed)s.failed++;}
  if(row.latencyMs!==null)s.latencies.push(row.latencyMs);
  if(row.microUsd!==null){s.knownCost++;s.microUsd+=BigInt(row.microUsd);}
}
function finish(s:Stats){
  const n=s.latencies.length;const sorted=s.latencies.sort((a,b)=>a-b);
  return {requests:s.requests,inputTokens:s.inputTokens,outputTokens:s.outputTokens,totalTokens:s.inputTokens+s.outputTokens,
    knownStatus:s.knownStatus,failed:s.failed,failureRate:s.knownStatus?s.failed/s.knownStatus:null,knownLatency:n,
    meanLatencyMs:n?sorted.reduce((a,b)=>a+b,0)/n:null,p50LatencyMs:n?sorted[Math.ceil(n*.5)-1]:null,
    p95LatencyMs:n?sorted[Math.ceil(n*.95)-1]:null,p99LatencyMs:n?sorted[Math.ceil(n*.99)-1]:null,
    knownCost:s.knownCost,costUsd:s.knownCost?formatLogUsd(s.microUsd):null};
}
export function analyzeAiUsageLog(source:string,format:LogFormat,group:LogGroup="day-model",budgetUsd="",options:LogOptions={}){
  if(source.length>AI_LOG_MAX_BYTES||new TextEncoder().encode(source).byteLength>AI_LOG_MAX_BYTES)throw new Error("Use a UTF-8 file of 512 KB or less.");
  let rows:unknown[];
  let inputLines:number[]=[];
  if(format==="json"){
    let data:unknown;
    try{data=JSON.parse(source.replace(/^\uFEFF/,""));}catch{throw new Error("Could not parse JSON. Provide an array of log records.");}
    if(!Array.isArray(data))throw new Error("Provide a JSON array of log records.");
    rows=data;
  }else if(format==="jsonl"){
    const lines=source.replace(/^\uFEFF/,"").split(/\r?\n/);
    rows=[];
    for(let i=0;i<lines.length;i++){
      if(!lines[i].trim())continue;
      if(rows.length>=AI_LOG_MAX_ROWS)throw new Error("Provide 1–"+AI_LOG_MAX_ROWS+" log records.");
      let value:unknown;
      try{value=JSON.parse(lines[i]);}catch{throw new Error("Could not parse JSON Lines at line "+(i+1)+".");}
      rows.push(value);inputLines.push(i+1);
    }
  }else{
    const {headers,data}=parseCsv(source,options.delimiter??",");
    const missing=REQUIRED.filter(field=>!headers.includes(field));
    if(missing.length)throw new Error("Missing CSV columns: "+missing.join(", "));
    if(data.length>AI_LOG_MAX_ROWS)throw new Error("Provide 1–"+AI_LOG_MAX_ROWS+" log records.");
    rows=data.map(cells=>Object.fromEntries(headers.map((name,index)=>[name,cells[index]])));
  }
  if(!rows.length||rows.length>AI_LOG_MAX_ROWS)throw new Error("Provide 1–"+AI_LOG_MAX_ROWS+" log records.");
  const limit=money(budgetUsd.trim(),"Budget");
  const from=options.from?.trim(),to=options.to?.trim(),modelFilter=options.model?.trim().toLowerCase();
  for(const [label,bound] of [["Start date",from],["End date",to]] as const){
    if(bound&&(!/^\d{4}-\d{2}-\d{2}$/.test(bound)||utcDay(bound,label)!==bound))throw new Error(label+" must be a valid YYYY-MM-DD UTC date.");
  }
  if(from&&to&&from>to)throw new Error("Start date must be on or before the end date.");
  if(options.status&&!["ok","error","unknown"].includes(options.status))throw new Error("Choose a valid status filter.");
  if(modelFilter&&modelFilter.length>120)throw new Error("Model filter must be 120 characters or fewer.");
  const total=fresh(), groups=new Map<string,{day:string|null;model:string|null;stats:Stats}>();
  for(const [i,input] of rows.entries()){
    const row=readRow(input,(format==="csv"?"CSV row "+(i+2):format==="jsonl"?"JSON Lines line "+inputLines[i]:"Record "+(i+1))+":");
    const status=row.failed===null?"unknown":row.failed?"error":"ok";
    if((from&&row.day<from)||(to&&row.day>to)||(modelFilter&&!row.model.toLowerCase().includes(modelFilter))||(options.status&&status!==options.status))continue;
    add(total,row);
    const day=group==="model"?null:row.day, model=group==="day"?null:row.model;
    const key=JSON.stringify([day,model]);
    const existing=groups.get(key);
    if(existing)add(existing.stats,row);
    else {const stats=fresh();add(stats,row);groups.set(key,{day,model,stats});}
  }
  const budget=limit===null||!total.requests?null:{limitUsd:formatLogUsd(BigInt(limit)),comparison:total.microUsd>BigInt(limit)?"over" as const:total.knownCost!==total.requests?"incomplete" as const:"within" as const};
  return {group,inputRecords:rows.length,filters:{from:from||null,to:to||null,model:options.model?.trim()||null,status:options.status??null},summary:finish(total),budget,rows:[...groups.values()].sort((a,b)=>(a.day??"").localeCompare(b.day??"")||(a.model??"").localeCompare(b.model??""))
    .map(({day,model,stats})=>({day,model,...finish(stats)}))};
}
export type AiUsageLogReport=ReturnType<typeof analyzeAiUsageLog>;

export function exportUsageGroupsCsv(report:AiUsageLogReport){
  return encodeCsv([
    ["utcDay","model","requests","inputTokens","outputTokens","totalTokens","knownStatus","failures","failureRate","knownLatency","meanLatencyMs","p50LatencyMs","p95LatencyMs","p99LatencyMs","knownCost","costUsd"],
    ...report.rows.map(row=>[row.day,row.model,row.requests,row.inputTokens,row.outputTokens,row.totalTokens,row.knownStatus,row.knownStatus?row.failed:null,row.failureRate,row.knownLatency,row.meanLatencyMs,row.p50LatencyMs,row.p95LatencyMs,row.p99LatencyMs,row.knownCost,row.costUsd]),
  ]);
}
