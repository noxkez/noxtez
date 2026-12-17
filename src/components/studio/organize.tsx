"use client";
import Wheel from "./wheel";
import { useEffect,useState } from "react";
import { save,type EditorProps } from "./common";
function Clock({focus}:{focus:boolean}){
 const [minutes,choose]=useState(25),[time,update]=useState(0),[start,run]=useState(0),[laps,lap]=useState<number[]>([]);
 useEffect(()=>{if(!start)return;const t=setInterval(()=>update(Date.now()-start),100);return ()=>clearInterval(t);},[start]);
 const total=minutes*60000;
 useEffect(()=>{if(focus&&time>=total&&start){run(0);update(total);}},[focus,time,total,start]);
 const format=(ms:number)=>{const t=focus?Math.ceil(ms/1000):Math.floor(ms/1000);return String(Math.floor(t/60)).padStart(2,"0")+":"+String(t%60).padStart(2,"0")+(focus?"":"."+Math.floor(ms/100)%10);};
 function reset(){run(0);update(0);lap([]);}
 return <div className="studio-stack">
 {focus&&<div className="visual-row">{[5,10,15,25,45,60].map(n=><button className="button button-outline" aria-pressed={n===minutes} key={n} onClick={()=>{reset();choose(n);}}>{n} min</button>)}</div>}
 <div className="clock-face">{focus&&time>=total?"Time’s up":format(focus?Math.max(0,total-time):time)}</div>
 {focus&&<progress max={total} value={Math.max(0,total-time)}/>}
 <div className="visual-row"><button className="button button-primary" onClick={()=>{if(focus&&time>=total){update(0);run(Date.now());}else run(start?0:Date.now()-time);}}>{start?"Pause":time>0&&(!focus||time<total)?"Resume":"Start"}</button><button className="button button-outline" onClick={reset}>Reset</button>{!focus&&<button className="button button-outline" disabled={!start} onClick={()=>lap([...laps,time])}>Lap</button>}</div>
 {laps.map((ms,i)=><div className="copy-line" key={i}>Lap {i+1}<b>{format(ms-(laps[i-1]??0))}</b><span>{format(ms)}</span></div>)}</div>;
}
function LocalPad({notes}:{notes:boolean}){
 const key=notes?"noxtez:notes":"noxtez:checklist";
 const [text,set]=useState(""),[items,change]=useState<{done:boolean;task:string}[]>([]),[status,setStatus]=useState("");
 useEffect(()=>{try{const old=localStorage.getItem(key);if(old){if(notes)set(old);else change(JSON.parse(old));}}catch{setStatus("Saved data unavailable.");}},[key,notes]);
 function store(value:string){try{localStorage.setItem(key,value);setStatus("Saved in this browser");}catch{setStatus("Storage unavailable. Download a copy before leaving.");}}
 function alter(v:typeof items){change(v);store(JSON.stringify(v));}
 return <div className="studio-stack">
  {notes?<label className="field">Your note<textarea rows={12} maxLength={150000} value={text} placeholder="Write a note…" onChange={e=>{set(e.target.value);store(e.target.value);}}/></label>:<>
    <form className="visual-row" onSubmit={e=>{e.preventDefault();if(text.trim()){alter([...items,{task:text.trim(),done:false}]);set("");}}}><label className="field grow">New task<input required value={text} maxLength={300} onChange={e=>set(e.target.value)}/></label><button className="button button-primary">Add task</button></form>
    <b>{items.filter(i=>i.done).length} / {items.length} completed</b>
    {items.map((item,i)=><div className="copy-line" key={i}><label className="check-field"><input type="checkbox" checked={item.done} onChange={()=>alter(items.map((x,j)=>j===i?{...x,done:!x.done}:x))}/>{item.task}</label><button className="button button-outline" onClick={()=>alter(items.filter((_,j)=>j!==i))}>Remove</button></div>)}
    <button className="button button-outline" onClick={()=>alter(items.filter(i=>!i.done))}>Clear completed</button>
  </>}
  <small role="status">{status}</small><button className="button button-primary" onClick={()=>save(notes?"notes.txt":"tasks.txt",notes?text:items.map(i=>(i.done?"[x] ":"[ ] ")+i.task).join("\n"))}>Save TXT</button>
 </div>;
}
function Calculator(){
 const [display,set]=useState("0"),[held,hold]=useState(0),[op,choose]=useState(""),[fresh,reset]=useState(true);
 function key(x:string){
   if(x==="C"||display==="Error"){set("0");hold(0);choose("");reset(true);return;}
   if(/^[.0-9]$/.test(x)){
     const before=fresh?"":display;
     if(x==="."&&before.includes("."))return;
     set(x==="."&&!before?"0.":before==="0"&&x!=="."?x:before+x);reset(false);return;
   }
   if(x==="±"||x==="%"){set(String(x==="±"?-Number(display):Number(display)/100));reset(false);return;}
   const b=Number(display);
   const value=!op||fresh?b:op==="+"?held+b:op==="−"?held-b:op==="×"?held*b:held/b;
   set(Number.isFinite(value)?String(+value.toPrecision(14)):"Error");hold(value);choose(x==="="?"":x);reset(true);
 }
 return <div className="keypad"><output>{display} {op}</output>{["C","±","%","÷","7","8","9","×","4","5","6","−","1","2","3","+","0",".","="].map(x=><button className={"button "+(x==="="?"button-primary":"button-outline")} key={x} onClick={()=>key(x)}>{x}</button>)}</div>;
}
export default function Organize({id}:EditorProps){
 const [now,time]=useState<Date>(),[zone,select]=useState("Asia/Kolkata");
 useEffect(()=>{if(id!=="world-clock")return;time(new Date());const timer=setInterval(()=>time(new Date()),1000);return ()=>clearInterval(timer);},[id]);
 if(id==="desk-calculator")return <Calculator/>;
 if(id==="quick-notes"||id==="task-list")return <LocalPad notes={id==="quick-notes"}/>;
 if(id==="world-clock")return <div className="studio-stack"><label className="field">Choose another time zone<select value={zone} onChange={e=>select(e.target.value)}>{Array.from(new Set(["Asia/Kolkata",...Intl.supportedValuesOf("timeZone")])).map(z=><option key={z}>{z}</option>)}</select></label>
 {Array.from(new Set([zone,"UTC","America/New_York","Europe/London","Asia/Tokyo","Australia/Sydney"])).map(z=><div key={z} className="copy-line">{z}<b>{now?.toLocaleString("en",{timeZone:z,dateStyle:"medium",timeStyle:"medium"})}</b></div>)}</div>;
 if(id==="event-builder")return <form className="studio-stack" onSubmit={e=>{
   e.preventDefault();const fd=new FormData(e.currentTarget),start=new Date(String(fd.get("start"))),end=new Date(+start+Number(fd.get("minutes"))*60000);
   const date=(d:Date)=>d.toISOString().replaceAll("-","").replaceAll(":","").replace(/\.\d{3}/,"");
   const title=String(fd.get("title")).replace(/[\\,;]/g,"\\$&").replace(/[\r\n]/g," ");
   save("event.ics",["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Noxtez//Calendar//EN","BEGIN:VEVENT","UID:"+crypto.randomUUID()+"@noxtez.local","DTSTAMP:"+date(new Date()),"DTSTART:"+date(start),"DTEND:"+date(end),"SUMMARY:"+title,"END:VEVENT","END:VCALENDAR",""].join("\r\n"));
 }}><label className="field">Event title<input required name="title" maxLength={180}/></label><label className="field">Start in local time<input required name="start" type="datetime-local"/></label><label className="field">Duration in minutes<input type="number" name="minutes" required min="1" max="10080" defaultValue="30"/></label><button className="button button-primary">Download event</button></form>;
 if(id==="random-picker")return <Wheel/>;
 return <Clock focus={id==="focus-timer"}/>;
}
