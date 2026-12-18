"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import {ArrowDown,ArrowUp,Download,FileArchive} from "lucide-react";
import {inspectFile} from "@/lib/files";
import type {CsvDelimiter} from "@/engine/csv";
import {appendCsvFiles,csvSplitColumns,splitCsvFile,CSV_BATCH_TOTAL_BYTES,type CsvPart} from "@/engine/csv-file-batch";
import {save,errorText,type EditorProps} from "./common";

type Source = {name:string; text:string};

export default function CsvFileBatch({id,files}:EditorProps) {
  const split = id === "csv-split";
  const [sources,setSources] = useState<Source[]>([]);
  const [delimiter,setDelimiter] = useState<CsvDelimiter>(",");
  const [splitMode,setSplitMode] = useState<"rows"|"column">("rows");
  const [rowSize,setRowSize] = useState("1000");
  const [groupColumn,setGroupColumn] = useState("");
  const [appendMode,setAppendMode] = useState<"match"|"union">("match");
  const [safe,setSafe] = useState(true);
  const [bom,setBom] = useState(false);
  const [result,setResult] = useState<CsvPart[]>([]);
  const [fileError,setFileError] = useState("");
  const [problem,setProblem] = useState("");
  const [building,setBuilding] = useState(false);
  const revision = useRef(0);

  useEffect(()=>{
    let active = true;
    if (!files.length) return;
    if (files.reduce((bytes,file)=>bytes+file.size,0) > CSV_BATCH_TOTAL_BYTES) {
      setFileError("Keep the total batch under 8 MB. Clear the selection and choose a smaller batch.");
      return;
    }
    void Promise.all(files.map(async file=>{
      const [bytes,inspect] = await Promise.all([file.arrayBuffer(),inspectFile(file)]);
      try { return {name:file.name,text:new TextDecoder("utf-8",{fatal:true}).decode(bytes),delimiter:inspect.delimiter}; }
      catch { throw new Error(file.name+" is not valid UTF-8. Re-save it as UTF-8 and select it again."); }
    })).then(items=>{if(active){setSources(items);if(items[0]?.delimiter)setDelimiter(items[0].delimiter);}},error=>{if(active)setFileError(errorText(error));});
    return ()=>{active=false;revision.current++;};
  },[files]);

  function resetResult() {
    revision.current++;
    setBuilding(false);
    setProblem("");
    setResult([]);
  }

  function move(index:number,direction:number) {
    const target=index+direction;
    if (target < 0 || target >= sources.length) return;
    const copy=[...sources];
    [copy[index],copy[target]]=[copy[target],copy[index]];
    setSources(copy);
    resetResult();
  }

  function downloadPart(part:CsvPart) {
    save(part.name,new Blob([bom ? "\uFEFF" : "",part.text],{type:"text/csv;charset=utf-8"}));
  }

  async function downloadZip() {
    const request=++revision.current;
    setProblem("");
    setBuilding(true);
    try {
      const {zip,strToU8}=await import("fflate");
      const entries=Object.fromEntries(result.map(part=>[part.name,strToU8((bom ? "\uFEFF" : "")+part.text)]));
      const bytes=await new Promise<Uint8Array>((resolve,reject)=>zip(entries,(error,output)=>error?reject(error):resolve(output)));
      if (request===revision.current) save("csv-parts.zip",new Blob([new Uint8Array(bytes)],{type:"application/zip"}));
    } catch (error) { if(request===revision.current)setProblem(errorText(error)); }
    finally { if(request===revision.current)setBuilding(false); }
  }

  const {headers,headerError}=useMemo<{headers:string[];headerError:string}>(()=>{
    if (!split || splitMode!=="column" || !sources[0]) return {headers:[],headerError:""};
    try { return {headers:csvSplitColumns(sources[0],delimiter),headerError:""}; }
    catch (error) { return {headers:[],headerError:errorText(error)}; }
  },[sources,split,splitMode,delimiter]);
  const effectiveHeader = headers.includes(groupColumn) ? groupColumn : (headers[0] ?? "");
  const waiting = files.length > 0 && sources.length===0 && !fileError;
  const enough = sources.length >= (split?1:2);

  return <form className="studio-stack" onSubmit={event=>{
    event.preventDefault();
    resetResult();
    try {
      const parts=split
        ? splitCsvFile(sources[0],splitMode==="rows"?{by:"rows",size:Number(rowSize)}:{by:"column",column:effectiveHeader},delimiter,safe)
        : [appendCsvFiles(sources,appendMode,delimiter,safe)];
      setResult(parts);
    } catch (error) { setProblem(errorText(error)); }
  }}>
    <p>{split
      ? "Choose a UTF-8 CSV. Each output keeps the header and original row order."
      : "Choose 2–12 UTF-8 CSV files using the same delimiter. Rows follow the file order below. This stacks rows; it does not match or remove them."}</p>
    {waiting && <p role="status">Reading local files…</p>}
    {fileError && <p className="form-error" role="alert">{fileError}</p>}
    {!split && sources.length > 0 && <ol className="studio-stack" aria-label="Append order">{sources.map((source,index)=>
      <li className="visual-row" key={index}>
        <span className="grow" style={{minWidth:0,overflowWrap:"anywhere"}}>{index+1}. {source.name}</span>
        <button className="button button-outline" type="button" aria-label={"Move file "+(index+1)+" up"} disabled={index===0} onClick={()=>move(index,-1)}><ArrowUp size={16}/></button>
        <button className="button button-outline" type="button" aria-label={"Move file "+(index+1)+" down"} disabled={index===sources.length-1} onClick={()=>move(index,1)}><ArrowDown size={16}/></button>
      </li>)}</ol>}
    <div className="visual-row">
      <label className="field grow">Delimiter
        <select value={delimiter} onChange={event=>{setDelimiter(event.target.value as CsvDelimiter);setGroupColumn("");resetResult();}}>
          <option value=",">Comma (,)</option><option value=";">Semicolon (;)</option><option value={"\t"}>Tab</option><option value="|">Pipe (|)</option>
        </select>
      </label>
      {split ? <label className="field grow">Split method
        <select value={splitMode} onChange={event=>{setSplitMode(event.target.value as "rows"|"column");resetResult();}}>
          <option value="rows">Rows per file</option><option value="column">Group by column</option>
        </select>
      </label> : <label className="field grow">Column matching
        <select value={appendMode} onChange={event=>{setAppendMode(event.target.value as "match"|"union");resetResult();}}>
          <option value="match">Require the same headers</option><option value="union">Keep all columns</option>
        </select>
      </label>}
    </div>
    {split && (splitMode==="rows"
      ? <label className="field">Rows per file (excluding the header)<input type="number" inputMode="numeric" min="1" max="100000" step="1" value={rowSize} onChange={event=>{setRowSize(event.target.value);resetResult();}} required/></label>
      : <label className="field">Group by column<select value={effectiveHeader} disabled={!headers.length} onChange={event=>{setGroupColumn(event.target.value);resetResult();}}>
          {!headers.length && <option value="">Select a readable CSV first</option>}
          {headers.map(header=><option key={header} value={header}>{header}</option>)}
        </select></label>)}
    <div className="studio-stack">
      <label><input type="checkbox" checked={safe} onChange={event=>{setSafe(event.target.checked);resetResult();}}/> Spreadsheet-safe export</label>
      <small>{safe ? "Adds a leading apostrophe to formula-like text so spreadsheet apps are less likely to run it." : "Exports formula-like values as written. Open the result in a spreadsheet only if you trust the original files."}</small>
      <label><input type="checkbox" checked={bom} onChange={event=>{setBom(event.target.checked);revision.current++;setBuilding(false);}}/> Add UTF-8 marker for Excel</label>
    </div>
    <p>{split ? "Up to 100 parts, 100,000 rows and 1 million cells." : "Headers match exactly by name, including capitalization. Keep all columns fills missing values with empty cells. Up to 8 MB total."}</p>
    <div className="visual-row"><button type="submit" className="button button-primary" disabled={!enough || !!headerError}>
      {split ? "Split CSV" : "Append CSV files"}
    </button></div>
    {(problem || headerError) && <p role="alert" className="form-error">{problem || headerError}</p>}
    {!!result.length && <section className="studio-stack" aria-label="CSV output">
      <h2>Ready to download</h2>
      <p role="status">{result.reduce((sum,part)=>sum+part.rows,0).toLocaleString()} data rows in {result.length.toLocaleString()} {result.length===1?"file":"files"}.</p>
      {split && result.length>1 && <div><button type="button" className="button button-primary" disabled={building} onClick={()=>void downloadZip()}>
        <FileArchive size={16}/>{building ? "Creating ZIP…" : "Download all as ZIP"}
      </button></div>}
      {result.map(part=><div className="visual-row" key={part.name}>
        <div className="grow" style={{minWidth:0,overflowWrap:"anywhere"}}><strong>{part.label}</strong><br/><small>{part.rows.toLocaleString()} {part.rows===1?"row":"rows"}</small></div>
        <button type="button" className="button button-outline" onClick={()=>downloadPart(part)} aria-label={split ? "Download "+part.label : "Download appended CSV"}>
          <Download size={16}/>Download CSV
        </button>
      </div>)}
    </section>}
  </form>;
}
