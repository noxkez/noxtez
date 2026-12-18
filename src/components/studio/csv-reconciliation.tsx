"use client";
import {useRef, useState} from "react";
import {parseCsv} from "@/engine/csv";
import {compareCsv, maxCsvBytes, maxKeyPairs, reconciliationCsv, reconciliationIssue, statuses} from "@/engine/csv-reconciliation";
import {save, errorText} from "./common";

type Input = {name: string; table: ReturnType<typeof parseCsv>};
type Side = "left" | "right";
type Pair = Record<Side,string>;
const emptyPair = ():Pair => ({left:"",right:""});
const labels = {matched: "Matched", "left-only": "Left only", "right-only": "Right only", duplicate: "Duplicate keys", blank: "Blank-key records"};

export default function CsvReconciliation() {
  const [left, setLeft] = useState<Input>();
  const [right, setRight] = useState<Input>();
  const [pairs, setPairs] = useState<Pair[]>([emptyPair()]);
  const [compareAmounts, setCompareAmounts] = useState(false);
  const [amounts, setAmounts] = useState<Pair>(emptyPair);
  const [errors, setErrors] = useState({left: "", right: ""});
  const [issue, setIssue] = useState("");
  const [result, setResult] = useState<ReturnType<typeof compareCsv>>();
  const leftRequest = useRef(0);
  const rightRequest = useRef(0);
  function clearResult() {setResult(undefined);setIssue("");}
  async function read(file: File | undefined, side: Side) {
    const request = side === "left" ? leftRequest : rightRequest;
    const token = ++request.current;
    const setInput = side === "left" ? setLeft : setRight;
    setInput(undefined);setPairs(previous=>previous.map(pair=>({...pair,[side]:""})));
    setAmounts(previous=>({...previous,[side]:""}));clearResult();
    setErrors(previous => ({...previous, [side]: ""}));
    if (!file) return;
    try {
      if (file.size > maxCsvBytes) throw Error("Choose a CSV of 1 MB or less.");
      const table = parseCsv(new TextDecoder("utf-8", {fatal: true}).decode(await file.arrayBuffer()));
      if (request.current === token) setInput({name: file.name, table});
    } catch (error) {
      if (request.current === token) setErrors(previous => ({...previous, [side]: errorText(error)}));
    }
  }
  const canCompare = !!left && !!right && pairs.every(pair=>pair.left!==""&&pair.right!=="") &&
    (!compareAmounts || amounts.left!==""&&amounts.right!=="");
  const maxPairs = Math.min(maxKeyPairs,left?.table.headers.length??0,right?.table.headers.length??0);
  const exceptions = result?.entries.filter(entry=>entry.status!=="matched" || entry.amount?.status==="different" || entry.amount?.status==="invalid")??[];

  return <section className="panel info-panel" aria-label="CSV reconciliation">
    <p>Open two CSVs with headers. Choose one key column per file, or add more pairs to match on all of them together. Case, spaces and leading zeroes stay intact. Duplicate keys are flagged instead of paired.</p>
    {(["left", "right"] as const).map(side => {
      const input = side === "left" ? left : right;
      const title = side === "left" ? "Left" : "Right";
      return <div key={side}>
        <label>{title} CSV <input type="file" accept=".csv,text/csv" onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          void read(file, side);
        }}/></label>
        {errors[side] && <p className="form-error" role="alert">{errors[side]}</p>}
        {input && <>
          {pairs.map((pair,index)=><p key={index}><label>{title} key column{index ? " "+(index+1) : ""} ({input.name}) <select aria-label={title+" key column"+(index ? " "+(index+1) : "")+" ("+input.name+")"} value={pair[side]} onChange={event => {
            const selection=event.target.value;
            setPairs(previous=>previous.map((p,i)=>i===index?{...p,[side]:selection}:p));
            clearResult();
          }}><option value="">Choose a column</option>
            {input.table.headers.map((header,i)=><option key={i} value={i} disabled={pairs.some((p,j)=>j!==index&&p[side]===String(i))}>{header}</option>)}
          </select></label></p>)}
          {compareAmounts && <p><label>{title} amount column <select aria-label={title+" amount column"} value={amounts[side]} onChange={event=>{
            const value=event.target.value;setAmounts(previous=>({...previous,[side]:value}));clearResult();
          }}><option value="">Choose an amount column</option>
            {input.table.headers.map((header,i)=><option key={i} value={i}>{header}</option>)}
          </select></label></p>}
        </>}
      </div>;
    })}
    {left&&right&&<>
      {maxPairs > 1 && <button type="button" className="button button-outline" disabled={pairs.length>=maxPairs}
        onClick={()=>{setPairs(previous=>[...previous,emptyPair()]);clearResult();}}>Add key pair</button>}
      {pairs.length>1 && <button type="button" className="button button-outline"
        onClick={()=>{setPairs(previous=>previous.slice(0,-1));clearResult();}}>Remove last key pair</button>}
      <p><label><input type="checkbox" checked={compareAmounts} onChange={event=>{setCompareAmounts(event.target.checked);clearResult();}}/> Compare amounts</label></p>
      {compareAmounts&&<p>Amounts are compared only for unique matched keys. Use the same currency or unit on both sides, plain decimals with a dot, and no currency symbols or separators. Delta is right minus left.</p>}
    </>}
    <button type="button" className="button button-primary" disabled={!canCompare}
      onClick={() => {
        if (!canCompare || !left || !right)return;
        try {
          setResult(compareCsv(left.table,pairs.map(pair=>Number(pair.left)),right.table,pairs.map(pair=>Number(pair.right)),
            compareAmounts ? {left:Number(amounts.left),right:Number(amounts.right)} : undefined));
          setIssue("");
        }catch(error){setResult(undefined);setIssue(errorText(error));}
      }}>Compare CSVs</button>
    {issue&&<p className="form-error" role="alert">{issue}</p>}
    {result && <div aria-live="polite">
      <h2>Results</h2>
      <ul>{statuses.map(status => <li key={status}>{labels[status]}: {result.counts[status]}</li>)}
        {result.comparesAmounts&&<><li>Equal amounts: {result.amountCounts.equal}</li><li>Amount differences: {result.amountCounts.different}</li><li>Invalid amounts: {result.amountCounts.invalid}</li></>}
      </ul>
      <p>Record numbers include the header. Matched means the key appears exactly once on each side.{result.comparesAmounts ? " It does not mean the amounts are equal." : " Other columns are not compared."}</p>
      <button type="button" className="button button-outline" onClick={()=>{
        try{
          save("csv-reconciliation.csv",new Blob([reconciliationCsv(result.entries,result)],{type:"text/csv;charset=utf-8"}));
          setIssue("");
        }catch(error){setIssue(errorText(error));}
      }}>Download full report</button>
      <h3>First 25 exceptions</h3>
      {!exceptions.length ? <p>{result.comparesAmounts?"No key or amount exceptions.":"No unmatched, duplicate, or blank keys."}</p> :
        <ul>{exceptions.slice(0,25).map((entry,i)=><li key={i} style={{overflowWrap:"anywhere"}}>
          {entry.amount?.status==="different"?"Amount difference":entry.amount?.status==="invalid"?"Invalid amount":labels[entry.status]}: {entry.key || "(blank)"}
          {" · Left: "}{entry.left.slice(0,10).join(", ") || "none"}{entry.left.length>10?"…":""}
          {" · Right: "}{entry.right.slice(0,10).join(", ") || "none"}{entry.right.length>10?"…":""}
          {entry.amount?.status==="different"&&<> · Delta: {entry.amount.delta}</>}
          {" · "}{reconciliationIssue(entry)}
        </li>)}</ul>}
    </div>}
  </section>;
}
