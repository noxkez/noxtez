"use client";
import {useEffect,useRef,useState} from "react";
import {invoiceFields} from "@/engine/invoice-review";
import {invoiceCandidates,type OCRFields} from "@/engine/invoice-candidates";

const labels={invoice_id:"Invoice ID",customer:"Customer",invoice_date:"Invoice date (YYYY-MM-DD)",due_date:"Due date (YYYY-MM-DD)",currency:"Currency code",amount:"Amount"};
type Draft={name:string,text:string,error?:string,fields:OCRFields,added?:boolean};
export function InvoiceScan({append}:{append:(fields:OCRFields)=>boolean}){
  const [drafts,setDrafts]=useState<Draft[]>([]);
  const [progress,setProgress]=useState("");
  const [error,setError]=useState("");
  const pending=useRef<AbortController|null>(null);
  useEffect(()=>()=>pending.current?.abort(),[]);
  async function scan(files:File[]){
    if(!files.length||pending.current)return;
    const controller=new AbortController();
    pending.current=controller;
    setDrafts([]);setError("");setProgress("Opening local reader…");
    try{
      const {scanInvoices}=await import("./invoice-ocr");
      await scanInvoices(files,controller.signal,
        message=>{if(!controller.signal.aborted)setProgress(message);},
        (name,text,failure)=>{if(!controller.signal.aborted)setDrafts(old=>[...old,{name,text,error:failure,fields:invoiceCandidates(text)}]);});
    }catch(err){if(!controller.signal.aborted)setError(err instanceof Error?err.message:"Could not read these invoices.");}
    finally{if(pending.current===controller){pending.current=null;setProgress("");}}
  }
  return <section aria-label="Read invoice documents">
    <h2>Read invoices from PDF or photo</h2>
    <p>Choose up to 3 English invoices (PDF, JPG, PNG; 8 MB each; up to 3 pages per PDF). Suggested fields can be wrong or missing. Check each field against the original before adding a row.</p>
    <label className="field">Choose invoice PDFs or photos
      <input type="file" multiple accept=".pdf,.jpg,.jpeg,.png" disabled={Boolean(progress)} onChange={e=>{const files=Array.from(e.target.files??[]);e.target.value="";void scan(files);}}/>
    </label>
    {progress&&<><p role="status">{progress}</p><button type="button" className="button button-outline" onClick={()=>{setProgress("Cancelling…");pending.current?.abort();}}>Cancel reading</button></>}
    {error&&<p className="form-error" role="alert">{error}</p>}
    {drafts.map((draft,index)=><fieldset key={index} className="visual-settings">
      <legend>{draft.name}</legend>
      {draft.error?<p className="form-error" role="alert">{draft.error}</p>:draft.added?<p role="status">Added to the CSV source below.</p>:<>
        <details><summary>Read extracted text</summary><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",maxHeight:"15rem",overflow:"auto"}}>{draft.text}</pre></details>
        {invoiceFields.map(field=><label key={field} className="field">{labels[field]}
          <input value={draft.fields[field]} onChange={e=>{const value=e.target.value;setDrafts(old=>old.map((item,i)=>i===index?{...item,fields:{...item.fields,[field]:value}}:item));}}/>
        </label>)}
        <button type="button" className="button button-outline" onClick={()=>{
          if(!append(draft.fields))return;
          setDrafts(old=>old.map((item,i)=>i===index?{...item,added:true}:item));
        }}>Add checked row to CSV</button>
      </>}
    </fieldset>)}
  </section>;
}
