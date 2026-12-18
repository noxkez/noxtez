import {strict as assert} from "node:assert";
import {test} from "node:test";
import {analyzeAiUsageLog,exportUsageGroupsCsv} from "../src/engine/ai-usage-log";

const first={timestamp:"2026-03-10T01:00:00+02:00",model:"alpha",inputTokens:3,outputTokens:8,latencyMs:50,status:"ok",costUsd:"0.000001"};
const second={timestamp:"2026-03-09T23:01:00Z",model:"alpha",inputTokens:4,outputTokens:6,latencyMs:100,status:"error",costUsd:"0.000004"};
const third={timestamp:"2026-03-09",model:"beta, preview",inputTokens:100,outputTokens:2};
test("CSV and JSON count exact tokens, group by UTC, and exclude missing observations",()=>{
  const csv='timestamp,model,inputTokens,outputTokens,latencyMs,status,costUsd\n'+first.timestamp+',alpha,3,8,50,ok,0.000001\n'+second.timestamp+',alpha,4,6,100,error,0.000004\n2026-03-09,"beta, preview",100,2,,,';
  const result=analyzeAiUsageLog(csv,"csv","day-model","0.000010");
  assert.deepEqual(result,analyzeAiUsageLog(JSON.stringify([first,second,third]),"json","day-model","0.000010"));
  assert.deepEqual(result.rows.map(r=>[r.day,r.model,r.requests]),[["2026-03-09","alpha",2],["2026-03-09","beta, preview",1]]);
  assert.equal(result.summary.totalTokens,123);
  assert.equal(result.summary.failureRate,.5);
  assert.equal(result.summary.meanLatencyMs,75);
  assert.equal(result.summary.p95LatencyMs,100);
  assert.equal(result.summary.costUsd,"0.000005");
  assert.equal(result.budget?.comparison,"incomplete");
  assert.equal(analyzeAiUsageLog(csv,"csv","day","0.000003").budget?.comparison,"over");
  assert.equal(analyzeAiUsageLog(JSON.stringify([first,second]),"json","model","0.000005").budget?.comparison,"within");
});
test("money remains exact beyond safe integer aggregate range",()=>{
  const source=JSON.stringify(Array(1_200).fill({...first,costUsd:"9999999.999999"}));
  assert.equal(analyzeAiUsageLog(source,"json").summary.costUsd,"11999999999.998800");
});
test("bad dates, unsupported fields, malformed rows and excessive input produce explicit errors",()=>{
  const run=(value:unknown)=>analyzeAiUsageLog(JSON.stringify([value]),"json");
  assert.throws(()=>run({...first,timestamp:"2026-02-29"}),/valid YYYY-MM-DD/);
  assert.throws(()=>run({...first,timestamp:"2026-01-02T12:00:00"}),/Z or an offset/);
  assert.throws(()=>run({...first,inputTokens:0.5}),/whole number/);
  assert.throws(()=>run({...first,costUsd:"0.0000001"}),/decimal/);
  assert.throws(()=>run({...first,status:"failed"}),/ok, error or omitted/);
  assert.throws(()=>analyzeAiUsageLog("timestamp,model\n2026-01-02,alpha","csv"),/Missing CSV columns/);
  assert.throws(()=>analyzeAiUsageLog("timestamp,model,inputTokens,outputTokens\n2026-01-02,alpha,50","csv"),/field count/);
  assert.throws(()=>analyzeAiUsageLog(" ".repeat(512_001),"csv"),/512 KB/);
});

test("JSON Lines and tab imports retain valid totals and include original-line errors",()=>{
  const jsonl="\uFEFF"+JSON.stringify(first)+"\n\n"+JSON.stringify(second);
  assert.equal(analyzeAiUsageLog(jsonl,"jsonl","model").summary.totalTokens,21);
  assert.throws(()=>analyzeAiUsageLog(jsonl+"\n{bad","jsonl"),/at line 4/);
  const tsv="timestamp\tmodel\tinputTokens\toutputTokens\n2026-03-09\tworking model\t50\t10";
  assert.equal(analyzeAiUsageLog(tsv,"csv","model","",{delimiter:"\t"}).summary.totalTokens,60);
});
test("combined inclusive UTC dates/model/status filters retain selected metric coverage",()=>{
  const text=JSON.stringify([first,second,third,{...second,timestamp:"2026-03-10T00:01:00Z"}]);
  const report=analyzeAiUsageLog(text,"json","day-model","0.000004",{from:"2026-03-09",to:"2026-03-09",model:"ALPHA",status:"error"});
  assert.equal(report.inputRecords,4);
  assert.equal(report.summary.requests,1);
  assert.equal(report.summary.knownLatency,1);
  assert.equal(report.summary.failureRate,1);
  assert.equal(report.budget?.comparison,"within");
  assert.equal(analyzeAiUsageLog(text,"json","day","",{status:"unknown"}).summary.knownStatus,0);
  assert.equal(analyzeAiUsageLog(text,"json","day","1",{model:"unmatched"}).budget,null);
  assert.throws(()=>analyzeAiUsageLog(text,"json","day","",{from:"2026-03-11",to:"2026-03-10"}),/on or before/);
});
test("nearest-rank percentiles ignore missing values and grouped CSV sanitizes model IDs",()=>{
  const rows=[...Array.from({length:20},(_,i)=>({...first,model:"=example",latencyMs:i+1})),{...third,model:"=example"}];
  const report=analyzeAiUsageLog(JSON.stringify(rows),"json","model");
  assert.equal(report.summary.knownLatency,20);
  assert.equal(report.summary.p50LatencyMs,10);
  assert.equal(report.summary.p95LatencyMs,19);
  assert.equal(report.summary.p99LatencyMs,20);
  assert.match(exportUsageGroupsCsv(report),/p50LatencyMs,p95LatencyMs,p99LatencyMs/);
  assert.match(exportUsageGroupsCsv(report),/,'=example,21,/);
});
