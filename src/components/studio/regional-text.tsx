"use client";
import {useState} from "react";
import {inspectRegionalText,regionalTextLimit} from "@/engine/regional-text";
import {Copy,save} from "./common";

const sample="తెలుగు • ಕನ್ನಡ • हिन्दी • தமிழ்\nÁ and A\u00a0B\nExample\u200btext";
export default function RegionalText(){
  const [input,setInput]=useState("");
  const [report,setReport]=useState<ReturnType<typeof inspectRegionalText>>();
  return <div className="visual-settings" style={{minWidth:0}}>
    <h2>Inspect multilingual text</h2>
    <p>Check copied text for mixed scripts, invisible formatting, and encoding replacement characters. This does not detect the language, translate, or correct spelling.</p>
    <label className="field"><span>Text to inspect</span><textarea rows={8} value={input} lang="und" spellCheck={false} maxLength={regionalTextLimit} onChange={e=>{setInput(e.target.value);setReport(undefined);}}/></label>
    <div className="visual-row">
      <button type="button" className="button button-primary" disabled={!input} onClick={()=>setReport(inspectRegionalText(input))}>Inspect text</button>
      <button type="button" className="button button-outline" onClick={()=>{setInput(sample);setReport(undefined);}}>Load example</button>
    </div>
    {report&&<section aria-label="Text inspection results" style={{minWidth:0}}>
      <h3>Writing systems</h3>
      <p role="status">{report.scripts.length>1?"Mixed scripts found. That can be normal for multilingual text.":report.scripts.length===1?"One script group found among letters and marks.":"No script-specific letters or marks found."}</p>
      {report.scripts.length>0&&<ul>{report.scripts.map(({script,count})=><li key={script}>{script}: {count.toLocaleString()} letters and marks</li>)}</ul>}
      <h3>Formatting characters</h3>
      <p>{report.found} found. Joiners, directional marks and non-breaking spaces can be intentional. Positions count Unicode code points from the start of each line.</p>
      {report.markings.length>0&&<div role="region" aria-label="Formatting positions" tabIndex={0} style={{maxHeight:400,overflow:"auto"}}>
        <table style={{width:"100%",textAlign:"start"}}>
          <thead><tr><th scope="col">Line</th><th scope="col">Column</th><th scope="col">Code</th><th scope="col">Character</th></tr></thead>
          <tbody>{report.markings.map(row=><tr key={row.line+":"+row.column}><td>{row.line}</td><td>{row.column}</td><td>{row.code}</td><td>{row.description}</td></tr>)}</tbody>
        </table>
      </div>}
      {report.found>report.markings.length&&<p>Showing the first {report.markings.length} positions.</p>}
      <h3>Unicode NFC</h3>
      <p>{report.changed?"NFC combines canonically equivalent sequences where applicable. It doesn’t remove invisible characters.":"This text is already in NFC. No changes are needed."}</p>
      {report.changed&&<><label className="field"><span>Normalized text</span><textarea rows={5} lang="und" readOnly value={report.normalized}/></label>
        <div className="visual-row"><Copy text={report.normalized} label="Copy normalized text"/><button type="button" className="button button-outline" onClick={()=>save("normalized.txt",report.normalized)}>Download text</button></div></>}
    </section>}
  </div>;
}
