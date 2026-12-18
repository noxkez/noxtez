"use client";
import {useEffect,useMemo,useState} from "react";
import {buildLeadQueue,filterLeadQueue,leadQueueCalendar,leadQueueCsv,leadSchedule,leadTable,localLeadDay,LEAD_MAX_BYTES,suggestLeadMapping,type LeadMapping,type LeadWindow} from "@/engine/lead-follow-up";
import {dateLabel,parseSalesDate} from "@/engine/sales-analysis";
import {inspectFile,readUtf8File} from "@/lib/files";
import {errorText,save,type EditorProps} from "./common";
import styles from "./lead-follow-up.module.css";

const views:Record<LeadWindow,string>={due:"Due & overdue",week:"Next 7 days + overdue",missing:"Missing or invalid dates",all:"All open"};
const initial:LeadMapping={name:-1,date:-1,dateFormat:"iso"};
export default function LeadFollowUp({files}:EditorProps){
  const file=files[0];
  const [table,setTable]=useState<ReturnType<typeof leadTable>>();
  const [mapping,setMapping]=useState(initial);
  const [date,setDate]=useState("");
  const [view,setView]=useState<LeadWindow>("due");
  const [status,setStatus]=useState("__any__");
  const [reviewed,setReviewed]=useState(new Set<number>());
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [downloadError,setDownloadError]=useState("");
  useEffect(()=>{setDate(localLeadDay());},[]);
  useEffect(()=>{
    if(!file)return;
    let active=true;
    setBusy(true);setError("");setTable(undefined);setReviewed(new Set());
    void (async()=>{
      try{
        if(file.size>LEAD_MAX_BYTES)throw Error("Choose a UTF-8 CSV of 4 MB or less.");
        const info=await inspectFile(file);
        if(info.format!=="CSV"||!info.delimiter)throw Error("Choose a CSV with one header row and a recognizable delimiter.");
        const parsed=leadTable(await readUtf8File(file),info.delimiter);
        if(active){setTable(parsed);setMapping(suggestLeadMapping(parsed.headers));}
      }catch(issue){if(active)setError(errorText(issue));}
      finally{if(active)setBusy(false);}
    })();
    return()=>{active=false;};
  },[file]);

  const queue=useMemo(()=>table&&mapping.name>=0&&mapping.date>=0&&mapping.name!==mapping.date?buildLeadQueue(table,mapping):undefined,[table,mapping]);
  const asOf=parseSalesDate(date,"iso");
  const visible=queue&&asOf!==undefined?filterLeadQueue(queue.leads,view,asOf,status,reviewed):[];
  const statuses=queue?[...new Set(queue.leads.filter(lead=>lead.status&&!lead.closed).map(lead=>lead.status))].sort((a,b)=>a.localeCompare(b)).slice(0,100):[];
  const hidden=queue?.leads.filter(lead=>lead.closed).length??0;
  const calendarDays=asOf===undefined?0:new Set(visible.flatMap(lead=>lead.date===undefined?[]:[Math.max(asOf,lead.date)])).size;
  function column(label:string,key:"name"|"date"|"status"|"action",optional=false){
    if(!table)return null;
    return <label className="field"><span>{label}</span><select value={mapping[key]??-1} onChange={event=>{
      const value=Number(event.currentTarget.value);
      setMapping({...mapping,[key]:value<0&&optional?undefined:value});setReviewed(new Set());setStatus("__any__");setDownloadError("");
    }}><option value={-1}>{optional?"None":"Select a column"}</option>{table.headers.map((header,index)=><option key={index} value={index}>{header}</option>)}</select></label>;
  }

  return <div className={styles.planner}>
    <p>Turn an exported lead list into a prioritized follow-up queue. This workspace never sends messages, contacts anyone, or syncs with a CRM or calendar.</p>
    {!file&&<p>Open a UTF-8 CSV with a lead name and next follow-up date. A status or next action column is optional. The original file is not changed.</p>}
    {busy&&<p role="status">Reading the list on this device…</p>}
    {error&&<p className="form-error" role="alert">{error}</p>}
    {table&&!busy&&<section className={styles.panel} aria-labelledby="lead-map-heading">
      <h2 id="lead-map-heading">Map your list</h2>
      <div className={styles.fields}>
        {column("Lead name column","name")}{column("Follow-up date column","date")}{column("Status column (optional)","status",true)}{column("Next action column (optional)","action",true)}
        <label className="field"><span>Imported date format</span><select value={mapping.dateFormat} onChange={event=>{setMapping({...mapping,dateFormat:event.currentTarget.value as LeadMapping["dateFormat"]});setReviewed(new Set());}}>
          <option value="iso">YYYY-MM-DD</option><option value="day-first">DD/MM/YYYY</option><option value="month-first">MM/DD/YYYY</option>
        </select></label>
        <label className="field"><span>Review date</span><input type="date" value={date} onChange={event=>setDate(event.currentTarget.value)}/></label>
      </div>
      {!queue&&<p>Choose a lead name column and a different column for its follow-up date.</p>}
      {asOf===undefined&&date!==""&&<p role="alert">Choose a valid review date.</p>}
    </section>}
    {queue&&asOf!==undefined&&<section className={styles.panel} aria-labelledby="lead-queue-heading">
      <h2 id="lead-queue-heading">Follow-up queue</h2>
      <p>Recognized closed and opt-out statuses are kept out of the queue. Review any unfamiliar status values before contacting a lead.</p>
      <div className={styles.views} aria-label="Queue views">
        {(Object.keys(views) as LeadWindow[]).map(mode=><button key={mode} type="button" className={"button "+(mode===view?"button-primary":"button-outline")} aria-pressed={mode===view} onClick={()=>{setView(mode);setDownloadError("");}}>{views[mode]}</button>)}
      </div>
      {statuses.length>0&&<label className="field"><span>Filter by lead status</span><select value={status} onChange={event=>{setStatus(event.currentTarget.value);setDownloadError("");}}>
        <option value="__any__">Any open status</option>{statuses.map(label=><option key={label} value={label}>{label}</option>)}
      </select></label>}
      <p role="status">{visible.length.toLocaleString()} {visible.length===1?"lead":"leads"} in this view · {hidden} closed or opted out · {queue.unnamed} with no name · {reviewed.size} marked reviewed in this session.</p>
      {visible.length===0?<p>No open leads match this view.</p>:<ol className={styles.rows}>
        {visible.slice(0,60).map(lead=><li key={lead.row} className={styles.row}>
          <div><strong dir="auto">{lead.name}</strong><small>{leadSchedule(lead,asOf)}{lead.date===undefined?lead.rawDate?" · "+lead.rawDate:"":" · "+dateLabel(lead.date)}{lead.status?" · "+lead.status:""}</small>{lead.action&&<p dir="auto">{lead.action}</p>}</div>
          <button type="button" className="button button-outline" aria-label={"Mark "+lead.name+" reviewed"} onClick={()=>setReviewed(current=>new Set([...current,lead.row]))}>Mark reviewed</button>
        </li>)}
      </ol>}
      {visible.length>60&&<p>Preview shows the first 60 leads. The CSV includes every lead in this view.</p>}
      <div className={styles.views}>
        <button type="button" className="button button-primary" disabled={!visible.length} onClick={()=>save("follow-up-queue.csv",new Blob([leadQueueCsv(visible,asOf)],{type:"text/csv;charset=utf-8"}))}>Download queue CSV</button>
        <button type="button" className="button button-outline" disabled={!calendarDays||calendarDays>100} onClick={()=>{
          setDownloadError("");
          try{save("follow-up-reminders.ics",new Blob([leadQueueCalendar(visible,asOf)],{type:"text/calendar;charset=utf-8"}));}
          catch(issue){setDownloadError(errorText(issue));}
        }}>Download calendar reminders</button>
        {reviewed.size>0&&<button type="button" className="button button-outline" onClick={()=>setReviewed(new Set())}>Undo all reviewed marks</button>}
      </div>
      <p>Calendar download creates generic all-day entries with counts only. Overdue items use the review date; missing dates are skipped. Import the file yourself if you want these reminders. The limit is 100 dates.</p>
      {downloadError&&<p className="form-error" role="alert">{downloadError}</p>}
    </section>}
  </div>;
}
