import test from "node:test";
import assert from "node:assert/strict";
import {compareKeywordEvidence, practicePrompts,starPrompts} from "../src/engine/career";

test("literal evidence handles aliases, phrases, technical punctuation, and case",()=>{
  const [sql,db,c,cpp,bi]=compareKeywordEvidence("Data role\nSQL and PostgreSQL\nC++ and Power BI","NoSQL and POSTGRES\nC++ projects\npower\tBI reports","SQL\nPostgreSQL | Postgres\nC\nC++\nPower BI");
  assert.equal(sql.job?.line,2);
  assert.equal(sql.resume,null);
  assert.equal(db.resume?.line,1);
  assert.deepEqual(c,{term:"C",job:null,resume:null});
  assert.equal(cpp.resume?.excerpt,"C++ projects");
  assert.equal(bi.resume?.line,3);
});
test("evidence treats regex-like input literally and bounds snippets",()=>{
  const result=compareKeywordEvidence("x".repeat(100)+" (a+?) "+"y".repeat(100),"worked with (a+?)","(a+?)\n(a+?)");
  assert.equal(result.length,1);
  assert.ok(result[0].job?.excerpt.startsWith("…"));
  assert.ok(result[0].job?.excerpt.endsWith("…"));
  assert.match(result[0].resume?.excerpt??"",/\(a\+\?\)/);
});
test("rejects invalid inputs instead of showing a misleading empty result",()=>{
  assert.throws(()=>compareKeywordEvidence("job","","sql"),/both/);
  assert.throws(()=>compareKeywordEvidence("job","resume",""),/1 to 40/);
  assert.throws(()=>compareKeywordEvidence("job","resume","SQL |"),/nonempty/);
  assert.throws(()=>compareKeywordEvidence("x".repeat(60001),"resume","SQL"),/60,000/);
});
test("interview tracks offer distinct questions and a four-part STAR review",()=>{
  assert.deepEqual(starPrompts.map(([name])=>name),["Situation","Task","Action","Result"]);
  const questions=Object.values(practicePrompts).flat();
  assert.equal(questions.length,new Set(questions).size);
  assert.ok(questions.length>=12);
});
