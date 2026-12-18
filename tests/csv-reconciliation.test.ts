import test from "node:test";
import assert from "node:assert/strict";
import {parseCsv} from "../src/engine/csv";
import {compareCsv,maxReconciliationReportBytes,reconciliationCsv,reconciliationIssue} from "../src/engine/csv-reconciliation";

test("reconciles unique exact keys and reports duplicate and blank records without guessing", () => {
  const left = parseCsv('id,value\r\n001,"two, words"\r\n1,left\r\nDUPE,a\r\nDUPE,b\r\n ,blank\r\n=2+2,left\r\n');
  const right = parseCsv("value,reference\none,001\ntwo,right\nthree,DUPE\nfour,\n");
  const result = compareCsv(left,0,right,1);
  assert.deepEqual(result.counts,{matched:1,"left-only":2,"right-only":1,duplicate:1,blank:2});
  assert.deepEqual(result.entries.find(x=>x.key==="DUPE"),{status:"duplicate",key:"DUPE",left:[4,5],right:[4]});
  assert.deepEqual(result.entries[0],{status:"matched",key:"001",left:[2],right:[2]});
  assert.deepEqual(result.entries.filter(x=>x.status==="blank").map(x=>[x.left,x.right]),[[[6],[]],[[],[5]]]);
  assert.match(reconciliationCsv(result.entries), /left-only,'=2\+2,7,/);
});

test("flags a duplicate even when absent from the other CSV and matches case and whitespace exactly", () => {
  const left = parseCsv("id\nABC\nABC\nabc\n xyz\n");
  const right = parseCsv("id\nAbc\nxyz\n");
  const result = compareCsv(left,0,right,0);
  assert.deepEqual(result.counts,{matched:0,"left-only":2,"right-only":2,duplicate:1,blank:0});
  assert.throws(()=>compareCsv(left,-1,right,0),/Choose a key column/);
});

test("compares composite keys without broadening exact matching, and subtracts amounts exactly", () => {
  const left = parseCsv("account,id,amount\nnorth,001,9007199254740993.123456789012\nsouth,001,-100.50\nsouth,1,-2.00\nwest,001,5\nwest,001,6\n,001,4\nA|B,C,12\nA,B|C,23");
  const right = parseCsv("reference,value,account\n001,9007199254740993.123456789013,north\n001,-100.50,south\n001,8,west\nC,12,A|B\nB|C,23,A\n02,1,west");
  const result = compareCsv(left,[0,1],right,[2,0],{left:2,right:1});
  assert.deepEqual(result.counts,{matched:4,"left-only":1,"right-only":1,duplicate:1,blank:1});
  assert.deepEqual(result.amountCounts,{equal:3,different:1,invalid:0});
  const first=result.entries[0];
  assert.deepEqual(first.keyParts,["north","001"]);
  assert.deepEqual(first.amount,{status:"different",left:"9007199254740993.123456789012",right:"9007199254740993.123456789013",delta:"0.000000000001"});
  const duplicate=result.entries.find(entry=>entry.status==="duplicate")!;
  assert.deepEqual(duplicate.left,[5,6]);
  assert.equal(duplicate.amount,undefined);
  assert.match(reconciliationIssue(duplicate),/duplicates? keys? in the left CSV/i);
  assert.deepEqual(result.entries.find(entry=>entry.status==="left-only")?.keyParts,["south","1"]);
  const report=parseCsv(reconciliationCsv(result.entries,result));
  assert.deepEqual(report.headers.slice(1,3),["Key 1","Key 2"]);
  assert.equal(report.data[0][1],"north");
  assert.equal(report.data[0][2],"001");
  assert.equal(report.data.find(row=>row[1]==="south"&&row[2]==="001")?.[6],"-100.50");
});

test("unknown amounts are not zero, and report guards formula-like entries including fullwidth markers", () => {
  const left=parseCsv('id,amount\n＝1+1,=2+2\nplain,-1.25\nblank, \nnegative,-20.25\n');
  const right=parseCsv('id,amount\n＝1+1,4\nplain,-2.50\nblank,\nnegative,+1.25\n');
  const result=compareCsv(left,0,right,0,{left:1,right:1});
  assert.deepEqual(result.amountCounts,{equal:0,different:2,invalid:2});
  assert.deepEqual(result.entries[2].amount,{status:"invalid",left:" ",right:"",invalid:["left","right"]});
  assert.deepEqual(result.entries[1].amount,{status:"different",left:"-1.25",right:"-2.50",delta:"-1.25"});
  assert.deepEqual(result.entries[3].amount,{status:"different",left:"-20.25",right:"+1.25",delta:"21.5"});
  const report=parseCsv(reconciliationCsv(result.entries,result));
  assert.equal(report.data[0][1],"'＝1+1");
  assert.equal(report.data[0][5],"'=2+2");
  assert.equal(report.data[1][7],"-1.25");
  assert.match(report.data[0][8],/left CSV/);
});

test("rejects invalid or repeated mappings and oversized reports rather than truncating",()=>{
  const table=parseCsv("id,amount\n001,5");
  assert.throws(()=>compareCsv(table,[0,0],table,[0,1]),/different key column/);
  assert.throws(()=>compareCsv(table,[0,1],table,[0]),/every pair/);
  assert.throws(()=>compareCsv(table,0,table,0,{left:1,right:4}),/amount column/);
  assert.throws(()=>reconciliationCsv([{status:"left-only",key:"a".repeat(maxReconciliationReportBytes+1),left:[2],right:[]}]),/exceed 16 MB/);
});
