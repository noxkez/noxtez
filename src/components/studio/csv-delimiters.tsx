"use client";
import {useEffect,useRef,useState} from "react";
import {csvDelimiters,convertDelimited} from "@/engine/csv";
import {inspectFile} from "@/lib/files";
import {errorText,save,type EditorProps} from "./common";

type Choice=keyof typeof csvDelimiters;
const choices:Record<Choice,string>={comma:"Comma (,)",semicolon:"Semicolon (;)",tab:"Tab (TSV)",pipe:"Pipe (|)"};
const limit=1_000_000;
export default function CsvDelimiters({files}:EditorProps){
  const [source,setSource]=useState("");
  const [input,setInput]=useState<Choice>("comma");
  const [output,setOutput]=useState<Choice>("semicolon");
  const [result,setResult]=useState<{text:string;rows:number}>();
  const [error,setError]=useState("");
  const [reading,setReading]=useState(false);
  const request=useRef(0);
  async function open(file:File){
    const token=++request.current;setResult(undefined);setError("");setSource("");setReading(true);
    try{
      if(file.size>limit)throw Error("Choose a file of 1 MB or less.");
      const [bytes, inspected]=await Promise.all([file.arrayBuffer(),inspectFile(file)]);
      const value=new TextDecoder("utf-8",{fatal:true}).decode(bytes);
      if(token===request.current){
        setSource(value);
        const original=(Object.entries(csvDelimiters) as [Choice,string][]).find(([,separator])=>separator===inspected.delimiter)?.[0];
        if(original){setInput(original);setOutput(original==="comma"?"semicolon":"comma");}
      }
    }catch(issue){if(token===request.current)setError(errorText(issue));}
    finally{if(token===request.current)setReading(false);}
  }
  useEffect(()=>{
    if(files[0])void open(files[0]);
    return ()=>{request.current++;};
  },[files]);
  function pick(label:string,value:Choice,set:(choice:Choice)=>void){
    return <label className="field"><span>{label}</span><select disabled={reading} value={value} onChange={event=>{
      set(event.target.value as Choice);setResult(undefined);setError("");
    }}>{Object.entries(choices).map(([id,title])=><option key={id} value={id}>{title}</option>)}</select></label>;
  }
  return <div className="lab">
    <label className="field"><span>Open local CSV, TSV or text file (1 MB max)</span><input type="file" accept=".csv,.tsv,.txt,.psv,text/csv,text/tab-separated-values,text/plain" onChange={event=>{
      const file=event.currentTarget.files?.[0];event.currentTarget.value="";
      if(file)void open(file);
    }}/></label>
    <label className="field"><span>Delimited text</span><textarea rows={8} value={source} maxLength={limit} disabled={reading} onChange={event=>{
      setSource(event.target.value);setResult(undefined);setError("");
    }}/></label>
    <div className="field-grid">{pick("From delimiter",input,setInput)}{pick("To delimiter",output,setOutput)}</div>
    <p>Choose the separator in the original file and the one required by your app. Semicolon is common in regional spreadsheet exports. Quoted fields and line breaks inside cells are kept. Formula-like cells are prefixed with an apostrophe for spreadsheet safety.</p>
    <button type="button" className="button button-primary" disabled={reading} onClick={()=>{
      setResult(undefined);setError("");
      try{
        if(new TextEncoder().encode(source).byteLength>limit)throw Error("Use delimited text of 1 MB or less.");
        const converted=convertDelimited(source,csvDelimiters[input],csvDelimiters[output]);
        if(!converted.rows)throw Error("Open a local file or paste delimited text first.");
        setResult(converted);
      }catch(issue){setError(errorText(issue));}
    }}>{reading?"Reading locally…":"Convert delimiter"}</button>
    {error&&<p className="form-error" role="alert">{error}</p>}
    {result&&<section aria-label="Converted result">
      <h2>Converted result</h2><p role="status">{result.rows} {result.rows===1?"record":"records"} converted. Preview shows up to 4,000 characters.</p>
      <pre className="answer" tabIndex={0}>{result.text.slice(0,4000)}</pre>
      <button type="button" className="button button-outline" onClick={()=>{
        const extension=output==="tab"?"tsv":output==="pipe"?"txt":"csv";
        const type=output==="tab"?"text/tab-separated-values":output==="pipe"?"text/plain":"text/csv";
        save("converted."+extension,new Blob([result.text],{type:type+";charset=utf-8"}));
      }}>Download converted file</button>
    </section>}
  </div>;
}
