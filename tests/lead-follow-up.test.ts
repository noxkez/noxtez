import test from "node:test";
import assert from "node:assert/strict";
import {buildLeadQueue,filterLeadQueue,leadQueueCalendar,leadQueueCsv,leadSchedule,leadTable,suggestLeadMapping} from "../src/engine/lead-follow-up";
import {parseSalesDate} from "../src/engine/sales-analysis";

const demo=[
  "Lead Name;Next Follow-up;Lead Status;Next Action",
  "Asha;2026-04-01;Qualified;Check quote",
  "Ravi;2026-04-02;New;Confirm budget",
  "Mina;2026-04-08;New;Send draft",
  "Ro;;New;Confirm date",
  "Jules;2026-02-30;New;Check date",
  "Casey;2026-04-01;Do not contact;Never contact",
  "Lena;2026-04-01;Closed - Won;Revision",
  ";2026-04-02;New;Missing name",
  '=SUM(1);2026-04-01;Qualified;"@external"',
].join("\n");
const ref=parseSalesDate("2026-04-02","iso")!;
const table=leadTable(demo,";");
const mapped=buildLeadQueue(table,suggestLeadMapping(table.headers));
test("due queue sorts oldest first; weekly and missing views suppress archived and opt-out rows",()=>{
  const run=(mode:"due"|"week"|"missing"|"all",status="__any__",reviewed=new Set<number>())=>filterLeadQueue(mapped.leads,mode,ref,status,reviewed);
  assert.deepEqual(run("due").map(lead=>lead.name),["Asha","=SUM(1)","Ravi"]);
  assert.deepEqual(run("week","New").map(lead=>lead.name),["Ravi","Mina"]);
  assert.deepEqual(run("missing").map(lead=>leadSchedule(lead,ref)),["No date","Check date"]);
  assert.equal(run("all").length,6);
  assert.equal(mapped.unnamed,1);
  assert.deepEqual(run("due","__any__",new Set([2])).map(lead=>lead.name),["=SUM(1)","Ravi"]);
});
test("queue export protects spreadsheet cells and never includes known blocked contacts",()=>{
 const csv=leadQueueCsv(mapped.leads,ref);
 assert.match(csv,/'=SUM\(1\)/);
 assert.match(csv,/'@external/);
 assert.doesNotMatch(csv,/Casey|Lena/);
});
test("calendar contains grouped generic dates with today's catch-up and no lead data",()=>{
 const ics=leadQueueCalendar(mapped.leads,ref,new Date("2026-04-02T10:11:12Z"),()=>"test");
 assert.match(ics,/DTSTAMP:20260402T101112Z\r\n/);
 assert.match(ics,/DTSTART;VALUE=DATE:20260402\r\nDTEND;VALUE=DATE:20260403\r\nSUMMARY:3 lead follow-ups/);
 assert.match(ics,/DTSTART;VALUE=DATE:20260408/);
 assert.doesNotMatch(ics,/Asha|Ravi|Casey|Lena|Mina|external|ATTENDEE|ORGANIZER/);
 assert.throws(()=>leadQueueCalendar([],ref),/1–100/);
});

test("updates a lead locally without touching the import or allowing closed lead edits",async()=>{
  const {reviseLead,searchLeads}=await import("../src/engine/lead-follow-up");
  const existing={row:2,name:"Zoë Rao",rawDate:"2026-01-10",date:20463,status:"New",action:"Call later",closed:false};
  const updated=reviseLead(existing,{date:"2026-02-20",action:"  Review estimate  "});
  assert.equal(existing.rawDate,"2026-01-10");
  assert.equal(updated.rawDate,"2026-02-20");
  assert.equal(updated.action,"Review estimate");
  assert.deepEqual(searchLeads([updated],"ZOË estimate"),[updated]);
  assert.deepEqual(searchLeads([updated],"Call"),[]);
  assert.equal(reviseLead(existing,{date:"",action:""}).date,undefined);
  assert.throws(()=>reviseLead(existing,{date:"2026-02-30",action:""}));
  assert.throws(()=>reviseLead({...existing,closed:true},{date:"",action:""}));
});
