"use client";
import {useEffect,useState} from "react";
import {invoiceExample,invoiceFields,reviewInvoices} from "@/engine/invoice-review";
import {errorText,save,type EditorProps} from "./common";
import {InvoiceScan} from "./invoice-scan";
import {appendInvoiceDraft} from "@/engine/invoice-candidates";

export default function InvoiceReview({files}:EditorProps){
  const [source,setSource]=useState("");
  const [result,setResult]=useState<ReturnType<typeof reviewInvoices>>();
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(Boolean(files[0]));
  useEffect(()=>{
    const file=files[0];
    if(!file)return;
    let active=true;
    void file.arrayBuffer().then(bytes=>new TextDecoder("utf-8",{fatal:true}).decode(bytes))
      .then(text=>{if(active)setSource(text);},()=>{if(active)setError("Could not read this file as UTF-8.");})
      .finally(()=>{if(active)setBusy(false);});
    return ()=>{active=false;};
  },[files]);
  const edit=(text:string)=>{setSource(text);setResult(undefined);setError("");};
  const download=(name:string,text:string)=>save(name,new Blob([text],{type:"text/csv;charset=utf-8"}));
  return <div className="visual-settings" style={{minWidth:0}}>
    <InvoiceScan append={fields=>{
      if(busy)return false;
      try{edit(appendInvoiceDraft(source,fields));return true;}
      catch(err){setError(errorText(err));return false;}
    }}/>
    <h2>Review invoice CSV</h2>
    <p>Paste or open one invoice register. Required columns: <code style={{overflowWrap:"anywhere"}}>{invoiceFields.join(", ")}</code>. Use one row per invoice. This checks the batch on this device; it does not create, send, or pay invoices.</p>
    <label>Invoice CSV source<textarea value={source} disabled={busy} onChange={e=>edit(e.target.value)} rows={8} style={{display:"block",width:"100%",fontFamily:"monospace"}}/></label>
    <div className="button-row">
      <button type="button" className="button button-primary" disabled={busy||!source.trim()} onClick={()=>{
        try{setResult(reviewInvoices(source));setError("");}catch(err){setResult(undefined);setError(errorText(err));}
      }}>Review invoice batch</button>
      <button type="button" className="button button-outline" disabled={busy} onClick={()=>edit(invoiceExample)}>Use sample</button>
    </div>
    {busy&&<p role="status">Reading CSV locally…</p>}
    {error&&<p role="alert" className="form-error">{error}</p>}
    {result&&<section aria-label="Invoice review results">
      <h2>Batch review</h2>
      <p role="status">{result.ready.length} ready · {result.exceptions.length} need attention</p>
      {!!result.exceptions.length&&<>
        <h3>Exception queue</h3><p>Correct the CSV above and review again. Duplicate IDs all stay in the queue until resolved.</p>
        <div role="region" aria-label="Exceptions" tabIndex={0} style={{overflow:"auto",maxHeight:"24rem"}}>
          <table><thead><tr><th scope="col">CSV record</th><th scope="col">Invoice ID</th><th scope="col">Fix needed</th></tr></thead>
          <tbody>{result.exceptions.slice(0,100).map(row=><tr key={row.record}><th scope="row">{row.record}</th><td style={{overflowWrap:"anywhere"}}>{row.values[0].slice(0,160)||"Missing"}</td><td>{row.issues.join(" ")}</td></tr>)}</tbody></table>
        </div>
        {result.exceptions.length>100&&<p>Showing the first 100 exceptions. Download the report for all exceptions.</p>}
      </>}
      <div className="button-row">
        {!!result.ready.length&&<button type="button" className="button button-primary" onClick={()=>download("validated-invoices.csv",result.readyCsv)}>Download ready invoices</button>}
        {!!result.exceptions.length&&<button type="button" className="button button-outline" onClick={()=>download("invoice-exceptions.csv",result.exceptionsCsv)}>Download exception report</button>}
      </div>
    </section>}
  </div>;
}
