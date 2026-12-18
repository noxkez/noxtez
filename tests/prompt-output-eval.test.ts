import { strict as assert } from "node:assert";
import { test } from "node:test";
import { evaluatePromptOutputs } from "../src/engine/prompt-output-eval";

const cases=[
  {id:"improved",rule:{type:"contains",value:"paid"},baseline:{text:"unresolved",inputTokens:1000,outputTokens:300},candidate:{text:"paid yesterday",inputTokens:800,outputTokens:200}},
  {id:"regressed",rule:{type:"json-keys",value:["amount","currency"]},baseline:{text:'{"amount":42,"currency":"USD"}',inputTokens:250},candidate:{text:'{"amount":42}',inputTokens:200,outputTokens:0}},
  {id:"literal",rule:{type:"exact",value:"Yes"},baseline:{text:" yes "},candidate:{text:"Yes"}},
  {id:"exclusion",rule:{type:"excludes",value:"[TODO]"},baseline:{text:"Complete [TODO]"},candidate:{text:"Complete"}},
];
test("scores deterministic rules, deltas, and only complete cost estimates",()=>{
  const result=evaluatePromptOutputs(JSON.stringify(cases),{baseline:{input:3,output:12},candidate:{input:2,output:6}});
  assert.equal(result.cases,4);
  assert.equal(result.baselinePassed,1);
  assert.equal(result.candidatePassed,3);
  assert.equal(result.improvements,3);
  assert.equal(result.regressions,1);
  assert.equal(result.rows[1].candidate.reason,"Missing keys: currency");
  assert.equal(result.cost.baseline.casesWithCost,1);
  assert.equal(result.cost.candidate.casesWithCost,2);
  assert.ok(Math.abs((result.cost.baseline.estimatedUsd??0)-.0066)<1e-9);
  assert.ok(Math.abs((result.cost.candidate.estimatedUsd??0)-.0032)<1e-9);
});
test("rejects malformed datasets and doesn't count inherited JSON keys",()=>{
  assert.throws(()=>evaluatePromptOutputs("{bad"),/parse JSON/);
  assert.throws(()=>evaluatePromptOutputs("[]"),/1–250/);
  assert.throws(()=>evaluatePromptOutputs(JSON.stringify([cases[0],cases[0]])),/Duplicate case ID/);
  assert.throws(()=>evaluatePromptOutputs(JSON.stringify([{...cases[0],candidate:{text:"paid",inputTokens:1.5}}])),/whole number/);
  assert.throws(()=>evaluatePromptOutputs(JSON.stringify([cases[0]]),{candidate:{input:-1,output:0}}),/prices/);
  const input=[{id:"keys",rule:{type:"json-keys",value:["toString"]},baseline:{text:"{}"},candidate:{text:'{"toString":null}'}}];
  assert.equal(evaluatePromptOutputs(JSON.stringify(input)).baselinePassed,0);
  assert.equal(evaluatePromptOutputs(JSON.stringify(input)).candidatePassed,1);
});
