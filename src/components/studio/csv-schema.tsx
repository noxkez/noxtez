"use client";
import {useEffect,useRef,useState} from "react";
import {csvSchemaMaxBytes,csvSchemaReport,csvSchemaTypes,readCsvForValidation,validateCsvSchema,type CsvSchemaRule,type CsvSchemaType} from "@/engine/csv-schema";
import {save} from "./common";

export default function CsvSchema() {
  const [ready,setReady] = useState(false);
  const [input,setInput] = useState("");
  const [table,setTable] = useState<ReturnType<typeof readCsvForValidation>>();
  const [rules,setRules] = useState<CsvSchemaRule[]>([]);
  const [result,setResult] = useState<ReturnType<typeof validateCsvSchema>>();
  const [error,setError] = useState("");
  const revision = useRef(0);
  useEffect(()=>{setReady(true);},[]);

  function load(source:string) {
    const parsed = readCsvForValidation(source);
    setTable(parsed);
    setRules(parsed.headers.map(column=>({column,type:"Text",required:false,unique:false})));
    setResult(undefined);
    setError("");
  }
  async function upload(file?:File) {
    if (!file) return;
    const request = ++revision.current;
    setTable(undefined);setResult(undefined);setError("");
    try {
      if (file.size > csvSchemaMaxBytes) throw new Error("Use a UTF-8 CSV file of up to 1 MB.");
      const source = new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());
      if (request !== revision.current) return;
      setInput(source);
      load(source);
    } catch(problem) {
      if (request === revision.current) setError(problem instanceof TypeError ? "Save the CSV as UTF-8 and try again." : (problem as Error).message);
    }
  }
  function setRule(index:number,updates:Partial<CsvSchemaRule>) {
    setResult(undefined);setError("");
    setRules(previous=>previous.map((rule,i)=>i===index ? {...rule,...updates} : rule));
  }

  return <div className="studio-stack">
    <p>Set rules for one comma-delimited CSV with a header row. Your file and report stay in this tab unless you download the report.</p>
    <label className="field">CSV file
      <input type="file" accept=".csv,text/csv" disabled={!ready} onChange={event=>{
        void upload(event.currentTarget.files?.[0]);event.currentTarget.value="";
      }}/>
    </label>
    <label className="field">CSV text
      <textarea rows={6} placeholder="Paste a comma-delimited CSV" spellCheck={false} maxLength={csvSchemaMaxBytes} disabled={!ready} value={input} onChange={event=>{
        ++revision.current;setInput(event.currentTarget.value);setTable(undefined);setResult(undefined);setError("");
      }}/>
    </label>
    <button type="button" className="button button-outline" disabled={!ready||!input.trim()} onClick={()=>{
      ++revision.current;
      try {load(input);} catch(problem) {setTable(undefined);setError((problem as Error).message);}
    }}>Read columns from text</button>
    {table&&<>
      <p>{table.data.length} data records · {table.headers.length} columns. Configure only the columns you want to check.</p>
      <p>Type checks trim surrounding spaces. Decimal numbers use a dot and no grouping separators. Uniqueness compares exact, case-sensitive values. Blank cells are only flagged when Required is checked.</p>
      {rules.map((rule,index)=><fieldset key={rule.column} className="studio-stack">
        <legend>{rule.column}</legend>
        <div className="visual-row">
          <label className="field grow">Type
            <select value={rule.type} onChange={event=>setRule(index,{type:event.currentTarget.value as CsvSchemaType})}>
              {csvSchemaTypes.map(type=><option key={type}>{type}</option>)}
            </select>
          </label>
          <label><input type="checkbox" checked={rule.required} onChange={event=>setRule(index,{required:event.currentTarget.checked})}/> Required</label>
          <label><input type="checkbox" checked={rule.unique} onChange={event=>setRule(index,{unique:event.currentTarget.checked})}/> Unique</label>
        </div>
      </fieldset>)}
      <button className="button button-primary" type="button" onClick={()=>{
        setError("");
        try {setResult(validateCsvSchema(table,rules));} catch(problem) {setError((problem as Error).message);}
      }}>Validate CSV</button>
    </>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {result && <>
      <p role="status">{result.issueCount} {result.issueCount===1?"issue":"issues"} in {result.invalidRecords} of {result.recordCount} records across {result.checkedColumns} checked columns.</p>
      {result.issues.length>0 && <>
        <p>Record 1 is the header. A quoted multiline field belongs to a single record. Showing up to 50 issues; the report includes up to {result.issues.length}.</p>
        {result.issueCount>result.issues.length&&<p>The report is limited to the first {result.issues.length} issues. Totals above include every issue.</p>}
        <div className="sheet-scroll" tabIndex={0} role="region" aria-label="Validation issues">
          <table><thead><tr>{["Record","Column","Issue","Expected"].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{result.issues.slice(0,50).map((issue,i)=><tr key={i}><td>{issue.record}</td><td>{issue.column}</td><td>{issue.code}</td><td>{issue.expected}</td></tr>)}</tbody>
          </table>
        </div>
        <button className="button button-outline" type="button" onClick={()=>save("csv-validation-report.csv",new Blob([csvSchemaReport(result.issues)],{type:"text/csv;charset=utf-8"}))}>Download issues CSV</button>
      </>}
    </>}
  </div>;
}
