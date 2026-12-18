"use client";
import {useRef,useState,type FormEvent} from "react";
import {blankInvoiceItem,invoiceCurrencies,validateInvoice,type InvoiceDetails,type InvoiceItem} from "@/engine/invoice-maker";
import {createInvoiceDraft,invoiceDetailLimits,invoiceItemLimits,openInvoiceDraft} from "@/engine/invoice-draft";
import {invoiceDocument} from "./invoice-pdf";
import {printInvoice} from "./invoice-print";
import {errorText,save} from "./common";

const fields:Record<keyof InvoiceDetails,string>={
 sender:"Business / sender name",senderAddress:"Sender address",senderContact:"Sender email / phone",senderTax:"Sender tax ID",
 customer:"Customer name",customerId:"Customer / account number",customerAddress:"Billing address",customerContact:"Customer email / phone",customerTax:"Customer tax ID",shipping:"Shipping address",
 number:"Invoice number",issued:"Invoice date",due:"Due date",po:"Purchase order reference",supplyDate:"Supply / delivery date",supplyPlace:"Place of supply",
 currency:"Currency",taxLabel:"Tax label (e.g. VAT or GST)",terms:"Payment terms / instructions",notes:"Notes",
};
const itemFields:Record<keyof InvoiceItem,string>={description:"Description",code:"SKU / HSN / SAC",quantity:"Quantity",unit:"Unit",rate:"Unit rate",discount:"Discount (%)",tax:"Tax (%)"};
const groups:[string,(keyof InvoiceDetails)[]][]=[
 ["Invoice details",["number","issued","due","po","supplyDate","supplyPlace","currency","taxLabel"]],
 ["From",["sender","senderAddress","senderContact","senderTax"]],
 ["Bill to",["customer","customerId","customerAddress","customerContact","customerTax","shipping"]],
];
const multiline=new Set(["senderAddress","customerAddress","shipping","terms","notes"]);
const required=new Set(["sender","customer","number","issued"]);
const dateKeys=new Set(["issued","due","supplyDate"]);
const grid={display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,14rem),1fr))",gap:".75rem"};
function initial(){
 return {...Object.fromEntries(Object.keys(fields).map(key=>[key,""])),currency:"USD"} as InvoiceDetails;
}
export default function InvoiceMaker(){
 const [details,setDetails]=useState(initial);
 const [items,setItems]=useState<InvoiceItem[]>(()=>[blankInvoiceItem()]);
 const [preview,setPreview]=useState<ReturnType<typeof invoiceDocument>>();
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 const [status,setStatus]=useState("");
 const [dirty,setDirty]=useState(false);
 const [opening,setOpening]=useState(false);
 const inputFile=useRef<HTMLInputElement>(null);
 const revision=useRef(0),opener=useRef(0);
 const change=()=>{revision.current++;setDirty(true);setPreview(undefined);setError("");setStatus("");};
 function saveDraft(){
  setError("");setStatus("");
  try{
   const record=createInvoiceDraft(details,items);
   const text=JSON.stringify(record,null,2);
   const name=details.number.replace(/[^\p{L}\p{N}_-]/gu,"_").slice(0,80)||"unsaved";
   save("invoice-draft-"+name+".json",new Blob([text],{type:"application/json;charset=utf-8"}));
   setDirty(false);setStatus("Editable invoice draft ready to save.");
  }catch(err){setError(errorText(err));}
 }
 async function importDraft(file:File){
  const request=++opener.current,startRevision=revision.current;
  setOpening(true);setError("");setStatus("");
  try{
   const draft=await openInvoiceDraft(file);
   if(request!==opener.current)return;
   if(startRevision!==revision.current)throw Error("The invoice changed while opening this draft. Try again when you’re ready to replace it.");
   if(dirty&&!window.confirm("Replace the current invoice? Save your current draft first if you want to keep it."))return;
   revision.current++;
   setDetails(draft.details);setItems(draft.items);setPreview(undefined);setDirty(false);
   setStatus("Editable invoice draft opened.");
  }catch(err){if(request===opener.current)setError(errorText(err));}
  finally{if(request===opener.current)setOpening(false);}
 }
 const field=(key:keyof InvoiceDetails)=>{
  const onChange=(value:string)=>{change();setDetails(old=>({...old,[key]:value}));};
  return <label className="field" key={key}>{fields[key]}{key==="currency"?
   <select value={details.currency} onChange={e=>onChange(e.target.value)}>{invoiceCurrencies.map(code=><option key={code}>{code}</option>)}</select>
   :multiline.has(key)?<textarea value={details[key]} onChange={e=>onChange(e.target.value)} rows={3} maxLength={invoiceDetailLimits[key]}/>
   :<input required={required.has(key)} type={dateKeys.has(key)?"date":"text"} value={details[key]} onChange={e=>onChange(e.target.value)} maxLength={invoiceDetailLimits[key]}/>}</label>;
 };
 function review(e:FormEvent){
  e.preventDefault();
  try{setPreview(invoiceDocument(details,items));setError("");setStatus("Invoice preview updated.");}
  catch(err){setPreview(undefined);setError(errorText(err));}
 }
 const totals=(()=>{try{return validateInvoice(details,items);}catch{return null;}})();
 async function download(){
  setBusy(true);setError("");setStatus("Creating PDF…");
  try{
   const {makeInvoicePdf}=await import("./invoice-pdf");
   const file=await makeInvoicePdf(details,items);
   const name=details.number.replace(/[^\p{L}\p{N}_-]/gu,"_").slice(0,80)||"invoice";
   save("invoice-"+name+".pdf",file);setStatus("PDF ready to save.");
  }catch(err){setError(errorText(err));setStatus("");}finally{setBusy(false);}
 }
 return <div className="visual-settings" style={{minWidth:0}}>
  <p>Build a detailed invoice on this device. You choose the tax and discount rates. This tool does not verify tax rules, send invoices, or collect payments.</p>
  <div className="button-row">
   <button type="button" className="button button-outline" disabled={opening} onClick={()=>inputFile.current?.click()}>{opening?"Opening draft…":"Open invoice draft (JSON)"}</button>
   <input type="file" hidden ref={inputFile} aria-label="Open invoice draft file" accept=".json,application/json" onChange={event=>{
    const file=event.currentTarget.files?.[0];event.currentTarget.value="";if(file)void importDraft(file);
   }}/>
   <button type="button" className="button button-outline" disabled={opening} onClick={saveDraft}>Save invoice draft (JSON)</button>
  </div>
  <p>Draft files can contain customer and payment details. They stay on this device unless you share them.</p>
  <form onSubmit={review} className="visual-settings">
   {groups.map(([title,keys])=><fieldset key={title} style={{minWidth:0}}>
    <legend>{title}</legend><div style={grid}>{keys.map(field)}</div>
   </fieldset>)}
   <h2>Line items</h2>
   {items.map((item,index)=><fieldset key={index} style={{minWidth:0}}>
    <legend>Item {index+1}</legend><div style={grid}>
     {(Object.keys(itemFields) as (keyof InvoiceItem)[]).map(key=><label className="field" key={key}>{itemFields[key]}<input maxLength={invoiceItemLimits[key]} required={["description","quantity","rate"].includes(key)} inputMode={["quantity","rate","discount","tax"].includes(key)?"decimal":"text"} value={item[key]} onChange={e=>{const value=e.target.value;change();setItems(old=>old.map((entry,i)=>i===index?{...entry,[key]:value}:entry));}}/></label>)}
    </div>
    {items.length>1&&<button type="button" className="button button-outline" onClick={()=>{change();setItems(old=>old.filter((_,i)=>i!==index));}}>Remove item {index+1}</button>}
   </fieldset>)}
   <button type="button" className="button button-outline" disabled={items.length>=50} onClick={()=>{change();setItems(old=>[...old,blankInvoiceItem()]);}}>Add item</button>
   <fieldset style={{minWidth:0}}><legend>Payment and notes</legend><div style={grid}>{field("terms")}{field("notes")}</div></fieldset>
   <p>Each line rounds the subtotal, then the discount, then tax on the discounted amount. The invoice totals add the rounded lines.</p>
   {totals&&<p><b>Amount due: {details.currency} {totals.money(totals.total)}</b></p>}
   <div className="button-row"><button type="submit" className="button button-primary">Preview invoice</button></div>
  </form>
  {error&&<p className="form-error" role="alert">{error}</p>}
  {status&&<p role="status">{status}</p>}
  {preview&&<section aria-label="Invoice preview" style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>
   {preview.map((block,index)=><section key={index}><h3>{block.title}</h3>{block.text.map((text,i)=><p key={i}>{text}</p>)}</section>)}
   <button type="button" className="button button-primary" disabled={busy} onClick={()=>void download()}>{busy?"Creating PDF…":"Download invoice PDF"}</button>
    <button type="button" className="button button-outline" onClick={()=>{
    try{printInvoice(preview);setError("");}catch(err){setError(errorText(err));}
   }}>Print / Save as PDF</button>
   <button type="button" className="button button-outline" onClick={()=>{
    const record={schemaVersion:1,details,items,amountDue:totals?.money(totals.total)??null};
    save("invoice-data.json",new Blob([JSON.stringify(record,null,2)],{type:"application/json;charset=utf-8"}));
   }}>Download invoice data (JSON)</button>
   <p>The direct PDF download renders text as images. Choose Print / Save as PDF for selectable text through your browser. Both use this device’s fonts; the JSON preserves the original text.</p>
  </section>}
 </div>;
}
