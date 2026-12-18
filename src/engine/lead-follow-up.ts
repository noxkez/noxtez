import {encodeCsv,parseCsv,type CsvDelimiter} from "./csv";
import {dateLabel,parseSalesDate,type DateFormat} from "./sales-analysis";

export const LEAD_MAX_BYTES=4_000_000;
export const LEAD_MAX_ROWS=20_000;
export type LeadMapping={name:number,date:number,status?:number,action?:number,dateFormat:Extract<DateFormat,"iso"|"day-first"|"month-first">};
export type LeadWindow="due"|"week"|"missing"|"all";
export type Lead={row:number,name:string,rawDate:string,date?:number,status:string,action:string,closed:boolean};
const key=(value:string)=>value.normalize("NFKC").trim().toLowerCase().replace(/[^a-z0-9]/g,"");
const excludedStatus=new Set(["closed","closedwon","closedlost","won","lost","converted","completed","done","inactive","unsubscribed","optout","optedout","donotcontact","donotcall","notinterested","dnc","spam","archived","cancelled","canceled"]);

export function leadTable(text:string,delimiter:CsvDelimiter){
  const table=parseCsv(text,delimiter);
  if(!table.data.length||table.data.length>LEAD_MAX_ROWS)throw Error("Import between 1 and 20,000 lead rows.");
  if(table.headers.length<2||table.headers.length>256)throw Error("Use 2–256 columns with a header row.");
  return table;
}
export function suggestLeadMapping(headers:string[]):LeadMapping {
  const tags=headers.map(key);
  const find=(names:string[])=>names.map(name=>tags.indexOf(name)).find(index=>index>=0);
  return {
    name:find(["leadname","contactname","fullname","name","companyname","company","customername","customer","contact","lead","email"])??-1,
    date:find(["nextfollowup","nextfollowupdate","followupdate","followup","duedate","reminderdate","nextactiondate","nextcontactdate","date"])??-1,
    status:find(["status","leadstatus","dealstage","stage","outcome"]),action:find(["nextaction","followupaction","action","notes","note"]),dateFormat:"iso",
  };
}
export function buildLeadQueue(table:ReturnType<typeof leadTable>,map:LeadMapping){
  if(!Number.isInteger(map.name)||!Number.isInteger(map.date)||map.name<0||map.date<0||map.name===map.date||map.name>=table.headers.length||map.date>=table.headers.length)
    throw Error("Select separate lead name and follow-up date columns.");
  const leads:Lead[]=[];
  let unnamed=0;
  for(const [index,record] of table.data.entries()){
    const name=record[map.name]?.trim()??"";
    if(!name){unnamed++;continue;}
    const rawDate=record[map.date]?.trim()??"";
    const status=map.status===undefined?"":(record[map.status]?.trim()??"");
    const action=map.action===undefined?"":(record[map.action]?.trim()??"");
    leads.push({row:index+2,name,rawDate,date:parseSalesDate(rawDate,map.dateFormat),status,action,closed:excludedStatus.has(key(status))});
  }
  return {leads,unnamed};
}
export function leadSchedule(lead:Lead,reference:number){
  return lead.date===undefined?(lead.rawDate?"Check date":"No date"):
    lead.date<reference?"Overdue":lead.date===reference?"Due today":"Upcoming";
}
export function filterLeadQueue(leads:Lead[],view:LeadWindow,reference:number,status:string,reviewed:ReadonlySet<number>){
  const visible=leads.filter(lead=>!lead.closed&&!reviewed.has(lead.row)&&(status==="__any__"||lead.status===status)&&(
    view==="all"||(view==="missing"?lead.date===undefined:lead.date!==undefined&&lead.date<=(view==="due"?reference:reference+7))));
  return visible.sort((a,b)=>(a.date??Infinity)-(b.date??Infinity)||a.row-b.row);
}
function csvCell(value:string){return /^[\t\n\r]/.test(value)?"'"+value:value;}
export function leadQueueCsv(leads:Lead[],reference:number){
  return encodeCsv([["Lead","Follow-up date","Status","Next action","Schedule"],...leads.filter(lead=>!lead.closed).map(lead=>[
    csvCell(lead.name),lead.date===undefined?"":dateLabel(lead.date),csvCell(lead.status),csvCell(lead.action),leadSchedule(lead,reference),
  ])]);
}
export function leadQueueCalendar(leads:Lead[],reference:number,now=new Date(),uid=()=>crypto.randomUUID()){
  const days=new Map<number,number>();
  for(const lead of leads)if(!lead.closed&&lead.date!==undefined){
    const day=Math.max(reference,lead.date);
    days.set(day,(days.get(day)??0)+1);
  }
  if(!days.size||days.size>100)throw Error("Choose a queue with 1–100 follow-up dates.");
  const stamp=now.toISOString().replace(/[-:]|\.\d{3}/g,"");
  const rows=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Noxtez//Lead Follow-up Planner//EN","CALSCALE:GREGORIAN"];
  for(const [day,count] of [...days.entries()].sort((a,b)=>a[0]-b[0])){
    const start=dateLabel(day).replaceAll("-",""),end=dateLabel(day+1).replaceAll("-","");
    rows.push("BEGIN:VEVENT","UID:"+uid()+"@noxtez.local","DTSTAMP:"+stamp,"DTSTART;VALUE=DATE:"+start,"DTEND;VALUE=DATE:"+end,
      "SUMMARY:"+count+" lead follow-up"+(count===1?"":"s"),"CLASS:PRIVATE","TRANSP:TRANSPARENT","END:VEVENT");
  }
  return [...rows,"END:VCALENDAR",""].join("\r\n");
}
export function localLeadDay(now=new Date()){
  return now.getFullYear()+"-"+String(now.getMonth()+1).padStart(2,"0")+"-"+String(now.getDate()).padStart(2,"0");
}

export type LeadEdit={date:string;action:string};
export function reviseLead(lead:Lead,edit:LeadEdit):Lead{
  if(lead.closed)throw Error("Closed and opted-out leads cannot be edited here.");
  const date=edit.date?parseSalesDate(edit.date,"iso"):undefined;
  if(edit.date&&date===undefined)throw Error("Enter a valid follow-up date.");
  if(edit.action.length>500)throw Error("Keep the next action to 500 characters or less.");
  return {...lead,date,rawDate:edit.date,action:edit.action.trim()};
}
export function searchLeads(leads:Lead[],query:string){
  const terms=query.normalize("NFKC").toLowerCase().trim().split(/\s+/).filter(Boolean);
  if(!terms.length)return leads;
  return leads.filter(({name,status,action})=>{
    const text=[name,status,action].join(" ").normalize("NFKC").toLowerCase();
    return terms.every(term=>text.includes(term));
  });
}
