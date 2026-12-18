import assert from "node:assert/strict";
import test from "node:test";
import {appendInvoiceDraft,invoiceCandidates} from "../src/engine/invoice-candidates";
import {reviewInvoices} from "../src/engine/invoice-review";

const input="Invoice Number: INV-004\nBill To: Acme, Inc.\nInvoice Date: 2026-01-12\nDue Date: 2026-02-04\nInvoice Total: USD 120.0001";
test("explicit OCR candidates flow into the normal reviewed CSV",()=>{
 const result=reviewInvoices(appendInvoiceDraft("",invoiceCandidates(input)));
 assert.equal(result.ready.length,1);
 assert.match(result.readyCsv,/"Acme, Inc\.".*120\.0001/);
});
test("ambiguous totals, currencies and regional dates stay unresolved",()=>{
 const result=invoiceCandidates(input.replace("2026-01-12","01/12/2026")+"\nGrand Total: INR 12.00");
 assert.equal(result.amount,"");
 assert.equal(result.currency,"");
 assert.equal(result.invoice_date,"");
 assert.equal(result.invoice_id,"INV-004");
});
test("adding an OCR draft respects the order of existing CSV headers",()=>{
 const source="customer,amount,currency,due_date,invoice_date,invoice_id";
 const result=reviewInvoices(appendInvoiceDraft(source,invoiceCandidates(input)));
 assert.equal(result.ready[0].values[0],"INV-004");
 assert.throws(()=>appendInvoiceDraft("bad,header",invoiceCandidates(input)),/header/);
});
