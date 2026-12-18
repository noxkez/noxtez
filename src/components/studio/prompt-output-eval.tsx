"use client";
import { useRef,useState } from "react";
import { Download,FileUp,Play } from "lucide-react";
import { evaluatePromptOutputs,PROMPT_EVAL_MAX_BYTES,type PromptEvalReport,type PromptRates } from "@/engine/prompt-output-eval";
import styles from "./prompt-output-eval.module.css";

const sample=JSON.stringify([
  {id:"order-status",rule:{type:"contains",value:"shipped"},baseline:{text:"In transit.",inputTokens:950,outputTokens:75},candidate:{text:"Your order shipped yesterday.",inputTokens:1020,outputTokens:68}},
  {id:"structured-reply",rule:{type:"json-keys",value:["status","reason"]},baseline:{text:'{"status":"open","reason":"Waiting"}',inputTokens:500,outputTokens:32},candidate:{text:'{"status":"open"}',inputTokens:480,outputTokens:18}},
  {id:"locale-code",rule:{type:"exact",value:"en-IN"},baseline:{text:"en-IN",inputTokens:350,outputTokens:10},candidate:{text:"en-IN",inputTokens:340,outputTokens:10}},
],null,2);
const prices=[
  ["baseIn","Baseline input price"],["baseOut","Baseline output price"],["candidateIn","Candidate input price"],["candidateOut","Candidate output price"],
] as const;
const amount=new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",minimumFractionDigits:2,maximumFractionDigits:10});
const usd=(value:number|null)=>value===null?"Not estimated":value>0&&value<1e-10?"Less than $0.0000000001":amount.format(value);
const emptyPrices={baseIn:"",baseOut:"",candidateIn:"",candidateOut:""};

export default function PromptOutputEval(){
  const [source,setSource]=useState("");
  const [rates,setRates]=useState(emptyPrices);
  const [report,setReport]=useState<PromptEvalReport>();
  const [issue,setIssue]=useState("");
  const [busy,setBusy]=useState(false);
  const fileInput=useRef<HTMLInputElement>(null);
  const generation=useRef(0);
  function changeSource(value:string){generation.current++;setSource(value);setReport(undefined);setIssue("");setBusy(false);}
  async function open(file:File|undefined){
    if(!file)return;
    const current=++generation.current;setBusy(true);setReport(undefined);setIssue("");
    try{
      if(!file.size||file.size>PROMPT_EVAL_MAX_BYTES)throw new Error("Choose a nonempty JSON file of 1 MB or less.");
      let value:string;
      try{value=new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());}
      catch{throw new Error("Could not read this file as UTF-8.");}
      if(generation.current===current)setSource(value);
    }catch(error){
      if(generation.current===current){setSource("");setIssue(error instanceof Error?error.message:"Could not read this file.");}
    }finally{if(generation.current===current)setBusy(false);}
  }
  function run(){
    setReport(undefined);setIssue("");
    try{
      const toRate=(input:string,output:string,lane:string)=>{
        if(!input.trim()&&!output.trim())return;
        if(!input.trim()||!output.trim())throw new Error("Enter both "+lane+" prices, or leave both blank.");
        return {input:Number(input),output:Number(output)};
      };
      const parsedRates:PromptRates={baseline:toRate(rates.baseIn,rates.baseOut,"baseline"),candidate:toRate(rates.candidateIn,rates.candidateOut,"candidate")};
      setReport(evaluatePromptOutputs(source,parsedRates));
    }catch(error){setIssue(error instanceof Error?error.message:"Could not compare the outputs.");}
  }
  function download(){
    if(!report)return;
    const blob=new Blob([JSON.stringify(report,null,2)+"\n"],{type:"application/json"});
    const url=URL.createObjectURL(blob), a=document.createElement("a");
    a.href=url;a.download="prompt-eval-report.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  return <div className={styles.workspace}>
    <section aria-labelledby="eval-input"><h2 id="eval-input">Import your test cases</h2>
      <p>Compare outputs you already collected. This tool does not run prompts, call models, or send your files anywhere.</p>
      <div className={styles.controls}>
        <input ref={fileInput} type="file" accept=".json,application/json" aria-label="Choose JSON test cases" hidden onChange={event=>{void open(event.target.files?.[0]);event.target.value="";}}/>
        <button type="button" className="button button-outline" onClick={()=>fileInput.current?.click()}><FileUp size={17} aria-hidden="true"/>Open JSON</button>
        <button type="button" className="button button-outline" onClick={()=>changeSource(sample)}>Load example</button>
      </div>
      <label className="field"><span>Cases JSON</span><textarea rows={10} value={source} onChange={event=>changeSource(event.target.value)} spellCheck={false} placeholder='[{"id":"example","rule":{"type":"exact","value":"yes"},"baseline":{"text":"no"},"candidate":{"text":"yes"}}]'/></label>
      <details><summary>Case format and rules</summary><p>Use a JSON array of up to 250 cases (1 MB). Each case needs a unique <code>id</code>, one <code>rule</code>, and <code>baseline</code> and <code>candidate</code> objects with a <code>text</code> string. Include optional <code>inputTokens</code> and <code>outputTokens</code> counts for cost estimates.</p>
      <ul><li><code>exact</code>, <code>contains</code> and <code>excludes</code> compare a string <code>value</code> literally, including letter case and whitespace.</li><li><code>json-keys</code> requires a valid JSON object with all listed top-level keys. Its <code>value</code> is an array of key names.</li></ul></details>
    </section>
    <fieldset className={styles.prices}><legend>Optional pricing in USD per million tokens</legend><p>Use your own rates. Leave both rates blank for either run to skip that estimate. Results exclude fees and discounts.</p>
      <div>{prices.map(([key,label])=><label className="field" key={key}><span>{label}</span><input type="number" step="any" min="0" max="1000000" placeholder="Not set" value={rates[key]} onChange={event=>{const value=event.target.value;setRates(current=>({...current,[key]:value}));setReport(undefined);setIssue("");}}/></label>)}</div>
    </fieldset>
    <div className={styles.controls}><button type="button" className="button button-primary" onClick={run} disabled={busy||!source.trim()}><Play size={17} aria-hidden="true"/>Compare outputs</button></div>
    {busy&&<p role="status">Reading JSON…</p>}{issue&&<p className="form-error" role="alert">{issue}</p>}
    {report&&<section className={styles.report} aria-labelledby="eval-results">
      <h2 id="eval-results">Comparison results</h2>
      <p role="status">Baseline: {report.baselinePassed}/{report.cases} passed · Candidate: {report.candidatePassed}/{report.cases} passed</p>
      <p>{report.improvements} improved · {report.regressions} regressed</p>
      <dl className={styles.cost}>{(["baseline","candidate"] as const).map(lane=><div key={lane}><dt>{lane==="baseline"?"Baseline":"Candidate"} estimated cost</dt><dd>{usd(report.cost[lane].estimatedUsd)} ({report.cost[lane].casesWithCost}/{report.cases} cases with an estimate)</dd></div>)}</dl>
      <button type="button" className="button button-outline" onClick={download}><Download size={17} aria-hidden="true"/>Download report</button>
      <div className={styles.table} role="region" aria-label="Case results" tabIndex={0}><table><caption>Cases and pass criteria</caption>
        <thead><tr><th scope="col">Case</th><th scope="col">Baseline</th><th scope="col">Candidate</th></tr></thead>
        <tbody>{report.rows.map(row=><tr key={row.id}><th scope="row">{row.id}<small>{row.rule}</small></th>
          {(["baseline","candidate"] as const).map(lane=><td key={lane}><b>{row[lane].pass?"Pass":"Fail"}</b><small>{row[lane].reason}</small>{row[lane].costUsd!==null&&<small>{usd(row[lane].costUsd)}</small>}</td>)}</tr>)}</tbody>
      </table></div>
    </section>}
  </div>;
}
