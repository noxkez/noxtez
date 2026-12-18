import assert from "node:assert/strict";
import {test} from "node:test";
import {createInvoiceDraft,invoiceDetailLimits,MAX_INVOICE_DRAFT_BYTES,openInvoiceDraft,parseInvoiceDraft} from "../src/engine/invoice-draft";
import {blankInvoiceItem,invoiceTotals,type InvoiceDetails} from "../src/engine/invoice-maker";
import {invoiceDocument} from "../src/components/studio/invoice-pdf";

const invoice=(currency="USD")=>({
 ...Object.fromEntries(Object.keys(invoiceDetailLimits).map(key=>[key,""])),
 currency,sender:"Sender & Co.",customer:"తెలుగు <Buyer>",number:"INV-001",issued:"2030-05-01",due:"2030-05-31",
 supplyDate:"2030-04-22",supplyPlace:"Hyderabad",po:"PO-25/6",customerId:"C-007",shipping:"Warehouse\nBlock 2",
 notes:"Please retain.\n".repeat(130),terms:"IBAN reference\nPay next month",
}) as InvoiceDetails;
const line=(description:string,rate:string,tax:string,quantity="1",discount="0")=>({
 ...blankInvoiceItem(),description,rate,tax,quantity,discount,code:"HSN-5",unit:"hours",
});

test("a long v2 draft restores exact Unicode fields, references, notes, and incomplete line inputs",async()=>{
 const details=invoice();
 const items=Array.from({length:50},(_,index)=>line("Task "+index,index===49?"":"3.50","0"));
 const fromFile=await openInvoiceDraft(new Blob([JSON.stringify(createInvoiceDraft(details,items))]));
 assert.deepEqual(fromFile,{format:"noxtez-invoice-draft",schemaVersion:2,details,items});
 assert.equal(fromFile.items[49].rate,"");
 assert.throws(()=>createInvoiceDraft(details,[...items,blankInvoiceItem()]),/1–50/);
});

test("older invoice-data.json opens, but its supplied amount due never becomes the saved value",()=>{
 const details=invoice("JPY"),items=[line("Analysis","101","8","1.5")];
 const draft=parseInvoiceDraft("\uFEFF"+JSON.stringify({schemaVersion:1,details,items,amountDue:"0"}));
 assert.deepEqual(draft,createInvoiceDraft(details,items));
 const result=invoiceTotals(draft.items,draft.details.currency);
 assert.equal(result.money(result.total),"164");
});

test("reject unsupported, large, malformed, injected, and out-of-bounds schema inputs",async()=>{
 const details=invoice(),items=[blankInvoiceItem()];
 assert.throws(()=>parseInvoiceDraft("not JSON"),/valid Noxtez/);
 assert.throws(()=>parseInvoiceDraft(JSON.stringify({schemaVersion:20,details,items})),/not supported/);
 assert.throws(()=>parseInvoiceDraft(JSON.stringify({schemaVersion:1,details:{...details,issued:"2030-02-30"},items})),/invalid date/);
 assert.throws(()=>parseInvoiceDraft(JSON.stringify({schemaVersion:1,details:{...details,po:"x".repeat(181)},items})),/too long/);
 assert.throws(()=>parseInvoiceDraft(JSON.stringify({schemaVersion:1,details,items:[{...items[0],rate:8}]})),/invalid/);
 assert.throws(()=>parseInvoiceDraft('{"schemaVersion":1,"__proto__":[],"details":{},"items":[]}'),/unexpected fields/);
 assert.throws(()=>parseInvoiceDraft(JSON.stringify({schemaVersion:1,details:{...details,owner:"injected"},items})),/unknown fields/);
 await assert.rejects(openInvoiceDraft(new Blob([new Uint8Array(MAX_INVOICE_DRAFT_BYTES+1)])),/512 KB/);
 await assert.rejects(openInvoiceDraft(new Blob([new Uint8Array([255,255,255])])),/UTF-8/);
});

test("mixed tax groups match rounded line totals and print with the invoice",()=>{
 const details={...invoice(),taxLabel:"VAT"};
 const items=[line("One","0.05","10"),line("Two","0.05","10.00"),line("Zero","2","0"),line("Discounted","100","5.25","1","10")];
 const result=invoiceTotals(items,details.currency);
 assert.deepEqual(result.taxGroups,[
  {rate:"0",net:200n,tax:0n},{rate:"5.25",net:9000n,tax:473n},{rate:"10",net:10n,tax:2n},
 ]);
 assert.equal(result.taxGroups.reduce((sum,group)=>sum+group.tax,0n),result.tax);
 assert.equal(result.taxGroups.reduce((sum,group)=>sum+group.net,0n),result.net);
 assert.equal(result.money(result.total),"96.85");
 const summary=invoiceDocument(details,items).find(block=>block.title==="Tax by rate (USD)");
 assert.deepEqual(summary?.text,["0% · Net amount: 2.00 · VAT: 0.00","5.25% · Net amount: 90.00 · VAT: 4.73","10% · Net amount: 0.10 · VAT: 0.02"]);
});

test("currency summaries preserve zero and three decimal minor units",()=>{
 const jpy=invoiceTotals([line("Japan","101","8","1.5")],"JPY");
 const kwd=invoiceTotals([line("Kuwait","1.001","10","1.5")],"KWD");
 assert.deepEqual(jpy.taxGroups,[{rate:"8",net:152n,tax:12n}]);
 assert.deepEqual(kwd.taxGroups,[{rate:"10",net:1502n,tax:150n}]);
 assert.equal(jpy.money(jpy.total),"164");
 assert.equal(kwd.money(kwd.total),"1.652");
});
