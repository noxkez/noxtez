import {strict as assert} from "node:assert";
import {test} from "node:test";
import {analyzeAiUsageLog} from "../src/engine/ai-usage-log";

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
