import test from "node:test";
import assert from "node:assert/strict";
import {parseCsv} from "../src/engine/csv";
import {compareCsv,reconciliationCsv} from "../src/engine/csv-reconciliation";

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
