"use client";
import {useRef,useState} from "react";
import {AI_LOG_MAX_BYTES,analyzeAiUsageLog,type AiUsageLogReport,type LogFormat,type LogGroup} from "@/engine/ai-usage-log";
import styles from "./ai-usage-log.module.css";

const sample="timestamp,model,inputTokens,outputTokens,latencyMs,status,costUsd\n2026-01-01T08:00:00Z,Sample Small,120,30,440,ok,0.000115\n2026-01-01T08:01:00Z,Sample Small,100,0,610,error,0.000050\n2026-01-02T09:03:00Z,Sample Large,300,80,900,ok,0.004000";
const integer=new Intl.NumberFormat("en-US");
const decimal=new Intl.NumberFormat("en-US",{maximumFractionDigits:2});
const ms=(value:number|null)=>value===null?"Not recorded":decimal.format(value)+" ms";
const usd=(value:string|null)=>value===null?"Not recorded":"$"+value;
const rate=(value:number|null)=>value===null?"Not recorded":decimal.format(value*100)+"%";
const budgetLabel={within:"Recorded spend is within budget.",over:"Recorded spend exceeds budget.",incomplete:"Budget comparison incomplete: costs are missing."};

export default function AiUsageLog(){
  const [source,setSource]=useState(""),[format,setFormat]=useState<LogFormat>("csv"),[group,setGroup]=useState<LogGroup>("day-model");
  const [budget,setBudget]=useState(""),[report,setReport]=useState<AiUsageLogReport>(),[error,setError]=useState(""),[reading,setReading]=useState(false);
  const upload=useRef<HTMLInputElement>(null), generation=useRef(0);
  function clear(){setError("");setReport(undefined);}
  function edit(value:string){generation.current++;setReading(false);setSource(value);clear();}
  async function open(file:File|undefined){
    if(!file)return;
    const current=++generation.current;
    setReading(true);clear();
    try{
      if(!file.size||file.size>AI_LOG_MAX_BYTES)throw new Error("Choose a nonempty UTF-8 file of 512 KB or less.");
      let next:string;
      try{next=new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());}
      catch{throw new Error("The log could not be read as UTF-8.");}
      if(generation.current!==current)return;
      if(/\.json$/i.test(file.name))setFormat("json");
      if(/\.csv$/i.test(file.name))setFormat("csv");
      setSource(next);
    }catch(issue){if(generation.current===current){setSource("");setError(issue instanceof Error?issue.message:"Could not read the log.");}}
    finally{if(generation.current===current)setReading(false);}
  }
  function run(){
    clear();
    try{setReport(analyzeAiUsageLog(source,format,group,budget));}
    catch(issue){setError(issue instanceof Error?issue.message:"Could not analyze the usage log.");}
  }
  function exportReport(){
    if(!report)return;
    const blob=new Blob([JSON.stringify(report,null,2)+"\n"],{type:"application/json"});
    const url=URL.createObjectURL(blob),link=document.createElement("a");
    link.href=url;link.download="ai-usage-summary.json";link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <div className={styles.workspace}>
    <section aria-labelledby="usage-source"><h2 id="usage-source">Import a usage log</h2><p>Summarize logs you already collected. No provider connection or live monitoring. Processing stays in this browser.</p>
      <div className={styles.controls}>
        <input ref={upload} type="file" accept=".csv,.json,text/csv,application/json" aria-label="Choose usage log file" hidden onChange={e=>{void open(e.target.files?.[0]);e.target.value="";}}/>
        <button type="button" className="button button-outline" onClick={()=>upload.current?.click()}>Open CSV or JSON</button>
        <button type="button" className="button button-outline" onClick={()=>{setFormat("csv");edit(sample);}}>Load example</button>
      </div>
      <div className={styles.fields}>
        <label className="field"><span>Log format</span><select value={format} onChange={e=>{setFormat(e.target.value as LogFormat);clear();}}><option value="csv">CSV (comma-separated)</option><option value="json">JSON array</option></select></label>
        <label className="field"><span>Group results by</span><select value={group} onChange={e=>{setGroup(e.target.value as LogGroup);clear();}}><option value="day-model">UTC day and model</option><option value="day">UTC day</option><option value="model">Model</option></select></label>
        <label className="field"><span>Budget (USD, optional)</span><input inputMode="decimal" placeholder="Not set" value={budget} onChange={e=>{setBudget(e.target.value);clear();}}/></label>
      </div>
      <label className="field"><span>Usage log</span><textarea rows={8} spellCheck={false} value={source} onChange={e=>edit(e.target.value)} placeholder="timestamp,model,inputTokens,outputTokens"/></label>
      <details><summary>Required fields and optional metrics</summary>
        <p>Use a comma-separated CSV with headers or a JSON array of objects, up to 3,000 records and 512 KB. Required fields: <code>timestamp</code>, <code>model</code>, <code>inputTokens</code>, <code>outputTokens</code>.</p>
        <p>Use a date (YYYY-MM-DD) or an ISO timestamp with a time zone; grouping uses UTC. Token counts are nonnegative whole numbers.</p>
        <p>Optional fields: <code>latencyMs</code> (whole milliseconds), <code>status</code> (<code>ok</code> or <code>error</code>), and <code>costUsd</code> (nonnegative USD with up to six decimal places; prefer strings in JSON). Missing amounts aren’t treated as zero.</p>
      </details>
      <div className={styles.controls}><button type="button" className="button button-primary" disabled={reading||!source.trim()} onClick={run}>Analyze usage</button></div>
      {reading&&<p role="status">Reading log…</p>}{error&&<p className="form-error" role="alert">{error}</p>}
    </section>
    {report&&<section className={styles.report} aria-labelledby="usage-results"><h2 id="usage-results">Usage summary</h2>
      <p role="status">{integer.format(report.summary.requests)} requests · {integer.format(report.summary.totalTokens)} total tokens</p>
      <dl className={styles.metrics}>
        <div><dt>Input tokens</dt><dd>{integer.format(report.summary.inputTokens)}</dd></div>
        <div><dt>Output tokens</dt><dd>{integer.format(report.summary.outputTokens)}</dd></div>
        <div><dt>Failure rate</dt><dd>{rate(report.summary.failureRate)} · {report.summary.failed}/{report.summary.knownStatus} with recorded status</dd></div>
        <div><dt>Latency</dt><dd>{ms(report.summary.meanLatencyMs)} mean · {ms(report.summary.p95LatencyMs)} p95 · {report.summary.knownLatency} measured</dd></div>
        <div><dt>Recorded cost</dt><dd>{usd(report.summary.costUsd)} · {report.summary.knownCost}/{report.summary.requests} requests priced</dd></div>
        {report.budget&&<div><dt>Budget: {usd(report.budget.limitUsd)}</dt><dd>{budgetLabel[report.budget.comparison]}</dd></div>}
      </dl>
      <button type="button" className="button button-outline" onClick={exportReport}>Download JSON report</button>
      <p>Showing {Math.min(report.rows.length,100)} of {report.rows.length} groups. The download includes every group.</p>
      <div className={styles.results} role="region" aria-label="Grouped usage results" tabIndex={0}>
        <table><caption>Usage by {report.group==="day"?"UTC day":report.group==="model"?"model":"UTC day and model"}</caption>
          <thead><tr>{report.group!=="model"&&<th scope="col">UTC day</th>}{report.group!=="day"&&<th scope="col">Model</th>}<th scope="col">Requests</th><th scope="col">Input tokens</th><th scope="col">Output tokens</th><th scope="col">Failures</th><th scope="col">P95 latency</th><th scope="col">Recorded cost</th></tr></thead>
          <tbody>{report.rows.slice(0,100).map(row=><tr key={JSON.stringify([row.day,row.model])}>{row.day&&<td>{row.day}</td>}{row.model&&<td>{row.model}</td>}<td>{integer.format(row.requests)}</td><td>{integer.format(row.inputTokens)}</td><td>{integer.format(row.outputTokens)}</td><td>{row.knownStatus?row.failed+"/"+row.knownStatus:"—"}</td><td>{row.knownLatency?ms(row.p95LatencyMs):"—"}</td><td>{usd(row.costUsd)} <small>{row.knownCost}/{row.requests}</small></td></tr>)}</tbody>
        </table>
      </div>
    </section>}
  </div>;
}
