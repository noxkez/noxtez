"use client";
import {useRef, useState} from "react";
import {parseCsv} from "@/engine/csv";
import {compareCsv, maxCsvBytes, reconciliationCsv, statuses} from "@/engine/csv-reconciliation";
import {save, errorText} from "./common";

type Input = {name: string; table: ReturnType<typeof parseCsv>};
const labels = {matched: "Matched", "left-only": "Left only", "right-only": "Right only", duplicate: "Duplicate keys", blank: "Blank-key records"};
export default function CsvReconciliation() {
  const [left, setLeft] = useState<Input>();
  const [right, setRight] = useState<Input>();
  const [leftKey, setLeftKey] = useState("");
  const [rightKey, setRightKey] = useState("");
  const [errors, setErrors] = useState({left: "", right: ""});
  const [result, setResult] = useState<ReturnType<typeof compareCsv>>();
  const leftRequest = useRef(0);
  const rightRequest = useRef(0);
  async function read(file: File | undefined, side: "left" | "right") {
    const request = side === "left" ? leftRequest : rightRequest;
    const token = ++request.current;
    const setInput = side === "left" ? setLeft : setRight;
    const setKey = side === "left" ? setLeftKey : setRightKey;
    setInput(undefined); setKey(""); setResult(undefined);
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
  return <section className="panel info-panel" aria-label="CSV reconciliation">
    <p>Open two CSVs with headers and choose the ID column in each. Keys are matched exactly, including case and spaces. Leading zeroes stay intact. Duplicate keys are flagged rather than paired.</p>
    {(["left", "right"] as const).map(side => {
      const input = side === "left" ? left : right;
      const key = side === "left" ? leftKey : rightKey;
      const setKey = side === "left" ? setLeftKey : setRightKey;
      const title = side === "left" ? "Left" : "Right";
      return <div key={side}>
        <label>{title} CSV <input type="file" accept=".csv,text/csv" onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          void read(file, side);
        }}/></label>
        {errors[side] && <p className="form-error" role="alert">{errors[side]}</p>}
        {input && <p><label>{title} key column ({input.name}) <select value={key} onChange={event => {
          setKey(event.target.value); setResult(undefined);
        }}><option value="">Choose a column</option>
          {input.table.headers.map((header, i) => <option key={i} value={i}>{header}</option>)}
        </select></label></p>}
      </div>;
    })}
    <button type="button" className="button button-primary" disabled={!left || !right || leftKey === "" || rightKey === ""}
      onClick={() => {
        if (left && right && leftKey !== "" && rightKey !== "")
          setResult(compareCsv(left.table, Number(leftKey), right.table, Number(rightKey)));
      }}>Compare CSVs</button>
    {result && <div aria-live="polite">
      <h2>Results</h2>
      <ul>{statuses.map(status => <li key={status}>{labels[status]}: {result.counts[status]}</li>)}</ul>
      <p>Record numbers include the header. Matched means the key appears exactly once on each side; other columns are not compared.</p>
      <button type="button" className="button button-outline" onClick={() =>
        save("csv-reconciliation.csv", new Blob([reconciliationCsv(result.entries)], {type: "text/csv;charset=utf-8"}))
      }>Download full report</button>
      <h3>First 25 exceptions</h3>
      {result.entries.length === result.counts.matched ? <p>No unmatched, duplicate, or blank keys.</p> :
        <ul>{result.entries.filter(entry => entry.status !== "matched").slice(0, 25).map((entry, i) =>
          <li key={i} style={{overflowWrap: "anywhere"}}>{labels[entry.status]}: {entry.key || "(blank)"}
            {" · Left: "}{entry.left.slice(0, 10).join(", ") || "none"}{entry.left.length > 10 ? "…" : ""}
            {" · Right: "}{entry.right.slice(0, 10).join(", ") || "none"}{entry.right.length > 10 ? "…" : ""}</li>)}</ul>}
    </div>}
  </section>;
}
