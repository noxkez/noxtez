"use client";
import {readUtf8File} from "@/lib/files";
import {useEffect,useState} from "react";
import {parseCsv} from "@/engine/csv";
import {encodeReshapedCsv,maxReshapeBytes,pivotCsv,unpivotCsv} from "@/engine/csv-reshape";
import {errorText,save,type EditorProps} from "./common";

export default function CsvReshape({files}:EditorProps){
  const [source,setSource]=useState("");
  const [table,setTable]=useState<ReturnType<typeof parseCsv>>();
  const [result,setResult]=useState<ReturnType<typeof parseCsv>>();
  const [mode,setMode]=useState("pivot");
  const [group,setGroup]=useState("");
  const [column,setColumn]=useState("");
  const [measure,setMeasure]=useState("");
  const [checks,setChecks]=useState<number[]>([]);
  const [error,setError]=useState("");
  function configure(text:string){
    setSource(text);setResult(undefined);setTable(undefined);setError("");
    setGroup("");setColumn("");setMeasure("");setChecks([]);
    try{
      if(new TextEncoder().encode(text).byteLength>maxReshapeBytes)throw Error("Use a CSV of 1 MB or less.");
      const parsed=parseCsv(text);
      if(!parsed.data.length)throw Error("Add at least one data record below the header.");
      setTable(parsed);
    }catch(issue){setError(errorText(issue));}
  }
  useEffect(()=>{
    let current=true;
    if(files[0])void readUtf8File(files[0]).then(text=>{if(current)configure(text);}).catch(issue=>{if(current)setError(errorText(issue));});
    return ()=>{current=false;};
  },[files]);
  function run(){
    if(!table)return;
    setError("");setResult(undefined);
    try{
      if(mode==="pivot" && (!group || !column))throw Error("Choose a row-group column and a new-column column.");
      setResult(mode==="pivot"?pivotCsv(table,Number(group),Number(column),measure?Number(measure):undefined):unpivotCsv(table,checks));
    }catch(issue){setError(errorText(issue));}
  }
  function select(label:string,value:string,set:(next:string)=>void,blank="Choose a column"){
    return <label className="field"><span>{label}</span><select value={value} onChange={e=>{set(e.target.value);setResult(undefined);setError("");}}>
      <option value="">{blank}</option>{table?.headers.map((name,i)=><option key={name} value={i}>{name}</option>)}
    </select></label>;
  }
  return <div className="lab">
    <label className="field"><span>CSV with header row</span><textarea rows={5} maxLength={maxReshapeBytes} value={source} onChange={e=>{
      setSource(e.target.value);setTable(undefined);setResult(undefined);setError("");
    }}/></label>
    <div className="visual-row"><button type="button" className="button button-outline" onClick={()=>configure(source)}>Load columns</button>
      <button type="button" className="button button-outline" onClick={()=>configure("Region,Quarter,Sales\nEast,Q1,0.10\nEast,Q1,0.20\nWest,Q2,12.50")}>Try sample</button></div>
    {table&&<>
      <p role="status">{table.data.length} records · {table.headers.length} columns</p>
      <label className="field"><span>Reshape operation</span><select value={mode} onChange={e=>{setMode(e.target.value);setResult(undefined);setError("");}}>
        <option value="pivot">Pivot: rows to columns</option><option value="unpivot">Unpivot: columns to rows</option>
      </select></label>
      {mode==="pivot"?<div className="field-grid">
        {select("Group rows by",group,setGroup)}{select("Create columns from",column,setColumn)}
        {select("Sum values from",measure,setMeasure,"Count rows (no value column)")}
      </div>:<fieldset><legend>Columns to turn into rows</legend>
        {table.headers.map((name,i)=><label key={name} className="visual-row"><input type="checkbox" checked={checks.includes(i)} onChange={e=>{
          setChecks(e.target.checked?[...checks,i]:checks.filter(x=>x!==i));setResult(undefined);setError("");
        }}/>{name}</label>)}<p>All other columns are retained. Blank values are kept.</p>
      </fieldset>}
      <button type="button" className="button button-primary" onClick={run}>{mode==="pivot"?"Pivot CSV":"Unpivot CSV"}</button>
    </>}
    {error&&<p className="form-error" role="alert">{error}</p>}
    {result&&<section aria-label="Reshaped result">
      <h2 tabIndex={-1}>Reshaped result</h2>
      <p role="status">{result.data.length} records · {result.headers.length} columns. Preview shows up to 10 records and 12 columns.</p>
      <div className="result-table"><table><thead><tr>{result.headers.slice(0,12).map(name=><th scope="col" key={name}>{name}</th>)}</tr></thead>
        <tbody>{result.data.slice(0,10).map((row,i)=><tr key={i}>{row.slice(0,12).map((value,j)=><td key={j}>{value}</td>)}</tr>)}</tbody></table></div>
      <button type="button" className="button button-outline" onClick={()=>save("reshaped.csv",new Blob([encodeReshapedCsv(result,mode==="pivot")],{type:"text/csv;charset=utf-8"}))}>Download full CSV</button>
    </section>}
  </div>;
}
