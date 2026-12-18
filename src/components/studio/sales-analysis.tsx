"use client";
import {useEffect,useState} from "react";
import {xlsxBook} from "@/engine/office";
import {csvSalesTable,compareSales,dateLabel,MAX_SALES_BYTES,parseSalesDate,salesEntries,salesMoney,salesReportCsv,salesTable,suggestSalesMapping,type DateFormat,type SalesMapping,type SalesTable} from "@/engine/sales-analysis";
import {inspectFile,readUtf8File} from "@/lib/files";
import {Copy,errorText,save,type EditorProps} from "./common";
import styles from "./sales-analysis.module.css";

const formats:Record<DateFormat,string>={iso:"YYYY-MM-DD (also ISO timestamps)","day-first":"DD/MM/YYYY","month-first":"MM/DD/YYYY",tally:"D-MMM-YYYY (for example, 5-Apr-2026)",excel:"Excel numbers (1900 date system)"};
type Book=Awaited<ReturnType<typeof xlsxBook>>;
type Output=ReturnType<typeof compareSales>&{quality:Omit<ReturnType<typeof salesEntries>,"data">};
function DailySales({result,money}:{result:Output;money:(value:number)=>string}){
  const values=result.daily.flatMap(({previous,current})=>[previous,current].filter(day=>day.count).map(day=>day.amount));
  const low=Math.min(0,...values),high=Math.max(0,...values);
  const width=600,height=168,padding=14,span=high-low||1;
  const x=(index:number)=>result.days===1?width/2:padding+index*(width-2*padding)/(result.days-1);
  const y=(amount:number)=>height-padding-(amount-low)*(height-2*padding)/span;
  function plot(series:"previous"|"current"){
    let connected=false;
    let path="";
    const points=result.daily.flatMap((pair,index)=>{
      const day=pair[series];
      if(!day.count){connected=false;return [];}
      path+=(connected?"L":"M")+x(index)+" "+y(day.amount)+" ";
      connected=true;
      return [{index,day}];
    });
    return <g className={series==="previous"?styles.previousLine:styles.currentLine}>
      <path d={path}/>
      {points.map(({index,day})=><circle key={index} cx={x(index)} cy={y(day.amount)} r={result.days>80?1.8:2.9} data-series={series}>
        <title>{dateLabel(day.date)}: {money(day.amount)} ({day.count} {day.count===1?"row":"rows"})</title>
      </circle>)}
    </g>;
  }
  return <section className={styles.trend} aria-labelledby="sales-daily-title">
    <h2 id="sales-daily-title">Daily comparison</h2>
    <p>Days are paired by position in each period. Gaps mean no usable rows, not zero sales.</p>
    <div className={styles.legend}><span className={styles.previousKey}>Previous period</span><span className={styles.currentKey}>Latest period</span></div>
    {values.length>0?<><svg role="img" aria-label="Daily recorded amounts across the previous and latest periods" viewBox={"0 0 "+width+" "+height} className={styles.chart}>
      {[padding,y(0),height-padding].map((point,index)=><line key={index} x1={padding} x2={width-padding} y1={point} y2={point} className={styles.grid}/>)}
      {plot("previous")}{plot("current")}
    </svg><div className={styles.scale}><span>Day 1{result.days>1?" to "+result.days:""} of each period</span><span>Scale: {money(low)} to {money(high)}</span></div></>:<p>No usable rows in these periods.</p>}
    <details className={styles.quality}>
      <summary>View daily amounts and row counts</summary>
      <div className={styles.scroll} role="region" aria-label="Daily sales table" tabIndex={0}>
        <table><thead><tr><th scope="col">Day</th><th scope="col">Previous date</th><th scope="col">Previous amount</th><th scope="col">Previous rows</th><th scope="col">Latest date</th><th scope="col">Latest amount</th><th scope="col">Latest rows</th></tr></thead><tbody>
          {result.daily.map(({previous,current},index)=><tr key={current.date}><th scope="row">{index+1}</th><td>{dateLabel(previous.date)}</td><td>{previous.count?money(previous.amount):"No usable rows"}</td><td>{previous.count}</td><td>{dateLabel(current.date)}</td><td>{current.count?money(current.amount):"No usable rows"}</td><td>{current.count}</td></tr>)}
        </tbody></table>
      </div>
    </details>
  </section>;
}
export default function SalesAnalysis({files}:EditorProps){
  const file=files[0];
  const [book,setBook]=useState<Book>([]);
  const [sheet,setSheet]=useState(0);
  const [table,setTable]=useState<SalesTable>();
  const [map,setMap]=useState<SalesMapping>();
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const [days,setDays]=useState("30");
  const [ending,setEnding]=useState("");
  const [result,setResult]=useState<Output>();
  const [notes,setNotes]=useState("");
  function open(rows:SalesTable){
    const suggested=suggestSalesMapping(rows);
    const dates=rows.rows.flatMap(row=>{const day=parseSalesDate(row[suggested.date]??"",suggested.dateFormat);return day===undefined?[]:[day];});
    setMap(suggested);
    if(dates.length){
      let first=Infinity,last=-Infinity;
      for(const day of dates){first=Math.min(first,day);last=Math.max(last,day);}
      setDays(String(Math.min(30,Math.max(1,Math.floor((last-first+1)/2)))));
    }
    setTable(rows);
    setEnding("");
    setResult(undefined);
    setNotes("");
  }
  useEffect(()=>{
    if(!file)return;
    let active=true;
    setError("");setLoading(true);setBook([]);setTable(undefined);setSheet(0);
    void (async()=>{
      try {
        if(file.size>MAX_SALES_BYTES)throw Error("Use an export of 8 MB or less.");
        const inspected=await inspectFile(file);
        if(inspected.format==="XLSX"){
          const workbook=await xlsxBook(await file.arrayBuffer());
          if(active){setBook(workbook);if(!workbook.length)throw Error("No readable worksheets were found.");}
          return;
        }
        if(inspected.format!=="CSV")throw Error("Choose a CSV or XLSX export.");
        if(!inspected.delimiter)throw Error("The CSV delimiter could not be detected. Open it in CSV Delimiter Converter first.");
        const parsed=csvSalesTable(await readUtf8File(file),inspected.delimiter);
        if(active)open(parsed);
      }catch(issue){if(active)setError(errorText(issue));}
      finally{if(active)setLoading(false);}
    })();
    return ()=>{active=false;};
  },[file]);
  useEffect(()=>{
    const selected=book[sheet];
    if(!selected)return;
    let active=true;
    setLoading(true);setError("");setTable(undefined);setResult(undefined);
    void selected.read().then(rows=>{
      if(active)open(salesTable(rows.map(row=>row.map(cell=>cell.text))));
    }).catch(issue=>{if(active)setError(errorText(issue));}).finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[book,sheet]);

  function field(label:string,key:"date"|"amount"|"group"|"order"|"currency"|"filter",optional=false){
    if(!table||!map)return null;
    return <label className="field"><span>{label}</span>
      <select required={!optional} value={map[key]===undefined||map[key]===-1?"":map[key]} onChange={event=>{
        const value=event.currentTarget.value;
        setMap({...map,[key]:value===""?(optional?undefined:-1):Number(value),...(key==="filter"?{filterValue:""}:{})});
        setResult(undefined);setError("");
      }}>
        <option value="">{optional?"None":"Choose a column"}</option>
        {table.headers.map((title,index)=><option key={index} value={index}>{title}</option>)}
      </select>
    </label>;
  }
  function analyze(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!table||!map)return;
    setError("");setResult(undefined);setNotes("");
    try {
      const quality=salesEntries(table,map);
      const end=ending?parseSalesDate(ending,"iso"):quality.last;
      if(end===undefined)throw Error("Enter a valid end date.");
      const next=compareSales(quality,Number(days),end);
      const metric=table.headers[map.amount];
      const money=(value:number)=>salesMoney(value)+(next.currency?" "+next.currency:"");
      const period=dateLabel(next.currentStart)+" to "+dateLabel(next.end);
      const previous=dateLabel(next.priorStart)+" to "+dateLabel(next.priorEnd);
      let text=!next.comparable?"The export does not demonstrate complete coverage for both periods. Totals are shown, but this is not a reliable drop comparison.":
        next.change===0?metric+" did not change between the two periods.":
        metric+(next.change<0?" fell by ":" rose by ")+money(Math.abs(next.change))+
        (next.percentage===undefined?"":" ("+Math.abs(next.percentage).toFixed(1)+"%)")+" compared with the previous "+next.days+" days.";
      if(next.comparable&&next.change!==0){
        const rowName=map.order===undefined?"usable rows":"distinct orders";
        const currentAverage=next.current.amount/next.current.count,priorAverage=next.previous.amount/next.previous.count;
        text+=" The current period contains "+next.current.count.toLocaleString()+" "+rowName+" versus "+next.previous.count.toLocaleString()+" previously.";
        if(Math.abs(currentAverage-priorAverage)>=0.5)text+=" The average amount per "+(map.order===undefined?"row":"order")+" "+(currentAverage<priorAverage?"fell":"rose")+" from "+money(Math.round(priorAverage))+" to "+money(Math.round(currentAverage))+".";
        if(map.group!==undefined&&next.largestDrop)text+=" The biggest recorded decrease was "+next.largestDrop.label+" ("+money(Math.abs(next.largestDrop.change))+").";
      }
      const excluded=quality.invalidDate+quality.invalidAmount+quality.missingOrder+quality.missingCurrency;
      if(excluded)text+=" "+excluded.toLocaleString()+" "+(excluded===1?"row was":"rows were")+" excluded for missing or invalid data; check the data quality details before acting on this comparison.";
      const review="Current: "+period+". Previous: "+previous+". "+text;
      setNotes(review);
      const {data: ignored, ...counts}=quality;
      setResult({...next,quality:counts});
    }catch(issue){setError(errorText(issue));}
  }

  const money=(value:number)=>salesMoney(value)+(result?.currency?" "+result.currency:"");
  return <div className={styles.analysis}>
    <p>Compare two consecutive periods of the same length, ending on the date you choose. Your export stays in this browser. This report explains what changed in the file, not what caused the change outside it.</p>
    {!file&&<p>Open a Shopify report, Tally table export, or Excel workbook with a header row, transaction dates and a single-currency sales column.</p>}
    {book.length>0&&<label className="field"><span>Worksheet</span><select value={sheet} onChange={event=>{setSheet(Number(event.currentTarget.value));setResult(undefined);}}>
      {book.map((source,index)=><option value={index} key={index}>{source.name}</option>)}
    </select></label>}
    {loading&&<p role="status">Reading export on this device…</p>}
    {error&&<p className="form-error" role="alert">{error}</p>}
    {table&&map&&!loading&&<form className={styles.mapping} onSubmit={analyze}>
      <h2>Map your sales data</h2>
      <p>{table.rows.length.toLocaleString()} rows in this table. Pick a sales-only amount column such as Net Sales. For Tally, use the voucher type filter to keep only Sales and confirm the correct Debit or Credit column. For Shopify order exports, use the order ID if Total repeats per line item.</p>
      <div className={styles.fields}>
        {field("Date column","date")}{field("Amount column","amount")}{field("Break down by","group",true)}
        {field("Unique order ID (optional)","order",true)}{field("Currency column (optional)","currency",true)}
        {field("Filter column (optional)","filter",true)}
        {map.filter!==undefined&&<label className="field"><span>Keep rows matching this value</span><input type="text" required value={map.filterValue??""} onChange={event=>{setMap({...map,filterValue:event.currentTarget.value});setResult(undefined);}}/></label>}
        <label className="field"><span>Date format</span><select value={map.dateFormat} onChange={event=>{setMap({...map,dateFormat:event.currentTarget.value as DateFormat});setResult(undefined);}}>
          {Object.entries(formats).map(([value,label])=><option key={value} value={value}>{label}</option>)}
        </select></label>
        <label className="field"><span>Amount number format</span><select value={map.decimal} onChange={event=>{setMap({...map,decimal:event.currentTarget.value as SalesMapping["decimal"]});setResult(undefined);}}>
          <option value="dot">1,234.56</option><option value="comma">1.234,56</option>
        </select></label>
        <label className="field"><span>Days in each period</span><input type="number" min={1} max={366} step={1} required value={days} onChange={event=>{setDays(event.currentTarget.value);setResult(undefined);}}/></label>
        <label className="field"><span>End date (optional)</span><input type="date" value={ending} onChange={event=>{setEnding(event.currentTarget.value);setResult(undefined);}}/></label>
      </div>
      <p className={styles.hint}>Leave end date empty to use the latest valid date. Dates use the calendar day printed in the export. Choose a completed day if the latest day is still in progress. Use one currency only; no exchange rates are applied.</p>
      <button type="submit" className="button button-primary">Analyze sales</button>
    </form>}
    {result&&map&&<section className={styles.results} aria-label="Sales comparison">
      <div className={styles.summary}>
        <dl><dt>Previous {result.days} days</dt><dd>{money(result.previous.amount)}</dd><dd>{dateLabel(result.priorStart)} to {dateLabel(result.priorEnd)}</dd></dl>
        <dl><dt>Latest {result.days} days</dt><dd>{money(result.current.amount)}</dd><dd>{dateLabel(result.currentStart)} to {dateLabel(result.end)}</dd></dl>
        <dl><dt>Change</dt><dd>{result.comparable?money(result.change):"Not comparable"}</dd><dd>{result.comparable&&result.percentage!==undefined?result.percentage.toFixed(1)+"%":"Percentage unavailable"}</dd></dl>
      </div>
      <div className={styles.conclusion} role="status"><h2>What changed?</h2><p>{notes}</p><Copy text={notes} label="Copy findings"/></div>
      <DailySales result={result} money={money}/>
      <div className={styles.export}>
        <button type="button" className="button button-outline" onClick={()=>{
          if(!table)return;
          const csv=salesReportCsv(result,result.quality,{
            metric:table.headers[map.amount],
            dateColumn:table.headers[map.date],
            breakdown:map.group===undefined?undefined:table.headers[map.group],
            filter:map.filter===undefined?undefined:table.headers[map.filter]+" = "+(map.filterValue??""),
            findings:notes,
          });
          save("sales-analysis.csv",new Blob([csv],{type:"text/csv;charset=utf-8"}));
        }}>Download analysis CSV</button>
        <p>Includes period totals, all daily pairs and groups, and data quality notes.</p>
      </div>
      {map.group!==undefined&&result.breakdown.length>0&&<div><h2>Breakdown</h2><p>Largest movements first. Showing {Math.min(20,result.breakdown.length)} of {result.breakdown.length} groups.</p><div className={styles.scroll} role="region" aria-label="Sales breakdown by group" tabIndex={0}>
        <table><thead><tr><th scope="col">Group</th><th scope="col">Previous</th><th scope="col">Latest</th><th scope="col">Change</th></tr></thead><tbody>
        {result.breakdown.slice(0,20).map(group=><tr key={group.label}><th scope="row">{group.label}</th><td>{money(group.previous)}</td><td>{money(group.current)}</td><td>{money(group.change)}</td></tr>)}
        </tbody></table>
      </div></div>}
      <details className={styles.quality}><summary>Data quality and assumptions</summary>
      <p>Excluded across the whole file: {result.quality.filtered} rows outside your filter, {result.quality.invalidDate} rows missing a valid date, {result.quality.invalidAmount} missing a valid amount, {result.quality.missingOrder} missing an order ID, {result.quality.missingCurrency} missing a currency, and {result.quality.repeated} repeated orders. The tool does not infer taxes, refunds, invalid orders, marketing attribution, or missing reporting days.</p>
      <p>Dates recorded: {dateLabel(result.quality.first)} to {dateLabel(result.quality.last)}. Rows outside your two periods are not included in totals. The comparison requires evidence that the export spans both periods; even then, verify any missing days before deciding what caused a change.</p></details>
    </section>}
  </div>;
}
