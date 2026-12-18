export const PROMPT_EVAL_MAX_BYTES = 1_000_000;
export const PROMPT_EVAL_MAX_CASES = 250;
type Rule = {type:"exact"|"contains"|"excludes";value:string} | {type:"json-keys";value:string[]};
type Run = {text:string;inputTokens?:number;outputTokens?:number};
type Rate = {input:number;output:number};
export type PromptRates = {baseline?:Rate;candidate?:Rate};

function record(value:unknown,label:string):Record<string,unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(label+" must be an object.");
  return value as Record<string,unknown>;
}
function nonEmpty(value:unknown,label:string,max:number) {
  if (typeof value!=="string" || !value.trim() || value.length>max) throw new Error(label+" must contain 1–"+max+" characters.");
  return value;
}
function tokens(value:unknown,label:string) {
  if (value===undefined) return;
  if (typeof value!=="number" || !Number.isInteger(value) || value<0 || value>100_000_000) throw new Error(label+" must be a whole number from 0 to 100,000,000.");
  return value;
}
function readRun(value:unknown,label:string):Run {
  const item=record(value,label);
  if (typeof item.text!=="string") throw new Error(label+".text must be a string.");
  return {text:item.text,inputTokens:tokens(item.inputTokens,label+".inputTokens"),outputTokens:tokens(item.outputTokens,label+".outputTokens")};
}
function readRule(value:unknown,label:string):Rule {
  const input=record(value,label);
  if(input.type==="json-keys"){
    if(!Array.isArray(input.value)||!input.value.length||input.value.length>30)throw new Error(label+".value needs 1–30 top-level JSON keys.");
    const keys=input.value.map((key,i)=>nonEmpty(key,label+".value["+i+"]",160));
    if(new Set(keys).size!==keys.length)throw new Error(label+".value contains duplicate keys.");
    return {type:input.type,value:keys};
  }
  if(input.type==="exact"||input.type==="contains"||input.type==="excludes"){
    if(typeof input.value!=="string" || (input.type!=="exact"&&!input.value.length))throw new Error(label+".value must be "+(input.type==="exact"?"a string.":"a nonempty string."));
    return {type:input.type,value:input.value};
  }
  throw new Error(label+".type must be exact, contains, excludes, or json-keys.");
}
function grade(rule:Rule,text:string):{pass:boolean;reason:string}{
  if(rule.type==="exact")return text===rule.value?{pass:true,reason:"Exact match"}:{pass:false,reason:"Does not match exactly"};
  if(rule.type==="contains")return text.includes(rule.value)?{pass:true,reason:"Expected text found"}:{pass:false,reason:"Expected text missing"};
  if(rule.type==="excludes")return text.includes(rule.value)?{pass:false,reason:"Excluded text found"}:{pass:true,reason:"Excluded text absent"};
  if(rule.type==="json-keys"){
    let object:Record<string,unknown>;
    try{object=record(JSON.parse(text),"Output");}
    catch{return {pass:false,reason:"Output is not a JSON object"};}
    const missing=rule.value.filter(key=>!Object.hasOwn(object,key));
    return missing.length?{pass:false,reason:"Missing keys: "+missing.join(", ")}:{pass:true,reason:"All required keys found"};
  }
  return {pass:false,reason:"Unknown rule"};
}
function checkRate(rate:Rate|undefined,lane:string){
  if (!rate) return;
  for (const value of [rate.input,rate.output])
    if (!Number.isFinite(value)||value<0||value>1_000_000) throw new Error(lane+" prices must be 0–1,000,000 USD per million tokens.");
}
function cost(run:Run,rate:Rate|undefined){
  if(!rate||run.inputTokens===undefined||run.outputTokens===undefined)return null;
  return run.inputTokens/1_000_000*rate.input+run.outputTokens/1_000_000*rate.output;
}

export function evaluatePromptOutputs(source:string,rates:PromptRates={}){
  if (source.length>PROMPT_EVAL_MAX_BYTES || new TextEncoder().encode(source).byteLength > PROMPT_EVAL_MAX_BYTES) throw new Error("Use a JSON file of 1 MB or less.");
  checkRate(rates.baseline,"Baseline");checkRate(rates.candidate,"Candidate");
  let data:unknown;
  try{data=JSON.parse(source);}catch{throw new Error("Could not parse JSON. Paste or open a JSON array of cases.");}
  if(!Array.isArray(data)||!data.length||data.length>PROMPT_EVAL_MAX_CASES)throw new Error("Provide a JSON array of 1–"+PROMPT_EVAL_MAX_CASES+" cases.");
  const seen=new Set<string>();
  const rows=data.map((value,i)=>{
    const label="Case "+(i+1);
    const item=record(value,label);
    const id=nonEmpty(item.id,label+".id",100).trim();
    if(seen.has(id))throw new Error("Duplicate case ID: "+id);
    seen.add(id);
    const rule=readRule(item.rule,label+".rule");
    const baseline=readRun(item.baseline,label+".baseline");
    const candidate=readRun(item.candidate,label+".candidate");
    return {
      id,rule:rule.type,
      baseline:{...grade(rule,baseline.text),costUsd:cost(baseline,rates.baseline)},
      candidate:{...grade(rule,candidate.text),costUsd:cost(candidate,rates.candidate)},
    };
  });
  const baselinePassed=rows.filter(row=>row.baseline.pass).length;
  const candidatePassed=rows.filter(row=>row.candidate.pass).length;
  const summarizeCost=(lane:"baseline"|"candidate")=>{
    const values=rows.flatMap(row=>row[lane].costUsd===null?[]:[row[lane].costUsd]);
    return {casesWithCost:values.length,estimatedUsd:values.length?values.reduce((a,b)=>a+b,0):null};
  };
  return {cases:rows.length,baselinePassed,candidatePassed,
    improvements:rows.filter(row=>!row.baseline.pass&&row.candidate.pass).length,
    regressions:rows.filter(row=>row.baseline.pass&&!row.candidate.pass).length,
    cost:{baseline:summarizeCost("baseline"),candidate:summarizeCost("candidate")},rows};
}
export type PromptEvalReport = ReturnType<typeof evaluatePromptOutputs>;
