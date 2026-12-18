import assert from "node:assert/strict";
import test from "node:test";
import {invoiceExample,reviewInvoices} from "../src/engine/invoice-review";

test("invoice review keeps exact decimals and exports only ready records",()=>{
  const result=reviewInvoices(invoiceExample+"\nINV-002,\"Mills, Inc.\",2026-03-01,2026-03-31,USD,12.0001\nINV-003,,2026-02-29,2026-02-27,usd,0");
  assert.equal(result.ready.length,2);
  assert.equal(result.exceptions.length,1);
  assert.equal(result.exceptions[0].issues.length,4);
  assert.match(result.readyCsv,/\"Mills, Inc\.\".*12\.0001/);
  assert.doesNotMatch(result.readyCsv,/INV-003/);
});
test("invoice review quarantines every duplicate old or new and distinguishes dates",()=>{
  const result=reviewInvoices(invoiceExample+"\n INV-001 ,Other,2026-01-01,2025-12-31,USD,10\nBroken,row");
  assert.equal(result.ready.length,0);
  assert.equal(result.exceptions.length,3);
  assert.match(result.exceptionsCsv,/duplicated/);
  assert.match(result.exceptionsCsv,/cannot precede/);
  assert.match(result.exceptionsCsv,/Expected 6 fields/);
});
test("invoice review exports spreadsheet-safe text and refuses a bad schema",()=>{
  const result=reviewInvoices(invoiceExample.replace("Acme","=literal"));
  assert.match(result.readyCsv,/'=literal/);
  assert.throws(()=>reviewInvoices("id,amount\n1,123"),/exactly these columns/);
});
