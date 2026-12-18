"use client";
import {useEffect,useState} from "react";
import {docxText,xlsxBook,sheetCsv,type SheetCell} from "@/engine/office";
import {Copy,save,errorText,type EditorProps} from "./common";

export default function OfficeEditor({id,files}:EditorProps){
  const file=files[0];
  const workbook=id==="xlsx-to-csv";
  const [text,setText]=useState<string|null>(null);
  const [sheets,setSheets]=useState<Awaited<ReturnType<typeof xlsxBook>>>([]);
  const [selected,setSelected]=useState(0);
  const [rows,setRows]=useState<SheetCell[][]|null>(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(true);
  useEffect(()=>{
    if(!file)return;
    let active=true;
    (async()=>{
      try{
        const bytes=await file.arrayBuffer();
        if(workbook){
          const result=await xlsxBook(bytes);
          if(active)setSheets(result);
        }else{
          const result=await docxText(bytes);
          if(active){setText(result);setBusy(false);}
        }
      }catch(error){if(active){setError(errorText(error));setBusy(false);}}
    })();
    return ()=>{active=false;};
  },[file,workbook]);
  useEffect(()=>{
    const sheet=sheets[selected];
    if(!sheet)return;
    let active=true;
    void sheet.read().then(result=>{if(active)setRows(result);},error=>{if(active)setError(errorText(error));}).finally(()=>{if(active)setBusy(false);});
    return ()=>{active=false;};
  },[sheets,selected]);
  if(!file)return null;
  const name=file.name.replace(/\.(?:xlsx|docx)$/i,"");
  const shownCols=Math.min(rows?.[0]?.length??0,12);
  return <div className="visual-settings" style={{minWidth:0}} aria-label={workbook?"Workbook results":"Extracted document"}>
    {sheets.length>0&&<label>Worksheet <select value={selected} onChange={e=>{
      setSelected(Number(e.currentTarget.value));setRows(null);setError("");setBusy(true);
    }}>{sheets.map((sheet,index)=><option key={index} value={index}>{sheet.name}</option>)}</select></label>}
    {busy&&<p role="status">Reading locally…</p>}
    {error&&<p className="form-error" role="alert">{error}</p>}
    {text!==null&&(text?
      <><label>Document body text<textarea readOnly style={{display:"block",width:"100%",resize:"vertical"}} rows={10} value={text.slice(0,30_000)}/></label>
      {text.length>30_000&&<p>Preview shows the first 30,000 characters. Copy and download include all extracted text.</p>}
      <div className="button-row"><Copy text={text} label="Copy text"/><button className="button button-primary" onClick={()=>save(name+".txt",text)}>Download TXT</button></div></>
      :<p role="status">No extractable body text was found.</p>)}
    {rows&&(rows.length?<><p>{rows.length.toLocaleString()} rows · {rows[0].length} columns · preview shows up to 20 rows and 12 columns</p>
      <div role="region" aria-label="Worksheet preview" tabIndex={0} style={{overflow:"auto",maxWidth:"100%",maxHeight:"24rem"}}>
        <table aria-label="Worksheet data" style={{tableLayout:"fixed",width:"max-content"}}>
          <thead><tr><th scope="col">Row</th>{Array.from({length:shownCols},(_,i)=><th scope="col" key={i}>{String.fromCharCode(65+i)}</th>)}</tr></thead>
          <tbody>{rows.slice(0,20).map((row,i)=><tr key={i}><th scope="row">{i+1}</th>{row.slice(0,shownCols).map((cell,c)=><td key={c} style={{padding:".4rem",minWidth:"5rem",maxWidth:"15rem",overflowWrap:"anywhere",whiteSpace:"pre-wrap"}}>{cell.text.slice(0,300)}{cell.text.length>300?"…":""}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <p>CSV contains all values in the selected sheet, not Excel formatting. Dates stored as numbers remain numbers. Formula cells use saved results when available and are blank otherwise. Formulas never run.</p>
      <button className="button button-primary" onClick={()=>save(name+"-"+sheets[selected].name.replace(/[^\p{L}\p{N}_-]/gu,"_")+".csv",new Blob([sheetCsv(rows)],{type:"text/csv;charset=utf-8"}))}>Download CSV</button>
    </>:<p role="status">This worksheet has no saved cell values.</p>)}
  </div>;
}
