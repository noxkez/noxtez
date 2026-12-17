"use client";
import {useState} from "react";
export function Inquiry({capacity,initial}:{capacity:number;initial:number}){
  const [placement,setPlacement]=useState(capacity?"home":"tool");
  const today=new Date(),until=new Date(+today+30*86400000);
  const [busy,setBusy]=useState(false),[status,setStatus]=useState("");
  return <form id="sponsorship" className="panel inquiry stack-form" onSubmit={async event=>{
    event.preventDefault();if(busy)return;
    const form=event.currentTarget;
    setBusy(true);setStatus("");
    try{
      const res=await fetch("/api/inquiries",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(Object.fromEntries(new FormData(form)))});
      const data=await res.json();
      if(!res.ok)throw Error(data.error);
      setStatus("Your inquiry is in the owner’s inbox.");form.reset();
    }catch(e){setStatus(e instanceof Error?e.message:"Could not submit. Try again.");}
    finally{setBusy(false);}
  }}>
    <h2>Sponsor a placement</h2>
    <p className="muted">Your email and campaign details go privately to the site owner. Your slot is booked once the owner confirms it. Dates use UTC and end at midnight on the end date.</p>
    <div className="field-grid">
      <label className="field"><span>Contact email</span><input name="email" autoComplete="email" required type="email" maxLength={254}/></label>
      <label className="field"><span>Ad placement</span><select name="placement" value={placement} onChange={e=>setPlacement(e.target.value)}>{capacity>0&&<option value="home">Home</option>}<option value="tool">Tool pages</option><option value="category">Category pages</option><option value="community">Community</option></select></label>
    </div>
    {placement==="home"&&<label className="field"><span>Homepage slot</span><select name="slot" defaultValue={initial?String(initial):""}><option value="">Any open slot</option>{Array.from({length:capacity},(_,i)=><option key={i} value={i+1}>Slot {i+1}{i===0?" · Featured":""}</option>)}</select></label>}
    <div className="field-grid">
      <label className="field"><span>Start date</span><input name="from" type="date" required defaultValue={today.toISOString().slice(0,10)}/></label>
      <label className="field"><span>End date</span><input name="until" type="date" required defaultValue={until.toISOString().slice(0,10)}/></label>
    </div>
    <label className="field"><span>Campaign details</span><textarea rows={4} placeholder="Your brand, campaign dates and goals" name="message" required minLength={10} maxLength={1000}/></label>
    <div><button className="button button-primary" disabled={busy}>{busy?"Sending…":"Send inquiry"}</button></div>
    {status&&<p role="status">{status}</p>}
  </form>;
}
