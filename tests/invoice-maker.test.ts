import test from "node:test";
import assert from "node:assert/strict";
import {blankInvoiceItem,invoiceDateValid,invoiceTotals} from "../src/engine/invoice-maker";
test("invoice rounds subtotal, discount and tax in minor units",()=>{
 const result=invoiceTotals([{...blankInvoiceItem(),description:"Hourly",quantity:"1.005",rate:"10.00",discount:"10",tax:"18"},{...blankInvoiceItem(),description:"Rounding",quantity:"1",rate:"0.05",tax:"10"}],"USD");
 assert.equal(result.money(result.lines[0].subtotal),"10.05");
 assert.equal(result.money(result.discount),"1.01");
 assert.equal(result.money(result.tax),"1.64");
 assert.equal(result.money(result.total),"10.73");
});
test("correct minor units for JPY and KWD; refuses locale ambiguity",()=>{
 const item={...blankInvoiceItem(),description:"Item",quantity:"1.5"};
 assert.equal(invoiceTotals([{...item,rate:"101"}],"JPY").total,152n);
 assert.equal(invoiceTotals([{...item,rate:"1.001"}],"KWD").money(1502n),"1.502");
 assert.throws(()=>invoiceTotals([{...item,rate:"1.001"}],"JPY"),/decimal/);
 assert.throws(()=>invoiceTotals([{...item,rate:"1,002"}],"USD"),/decimal/);
 assert.throws(()=>invoiceTotals([{...item,rate:"5",tax:"100.01"}],"USD"),/100%/);
});
test("calendar accuracy includes leap years and rejects rollover dates",()=>{
 assert.equal(invoiceDateValid("2024-02-29"),true);
 assert.equal(invoiceDateValid("2025-02-29"),false);
 assert.equal(invoiceDateValid("2025-04-31"),false);
});
