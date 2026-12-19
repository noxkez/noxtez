"use client";
import { useCallback,useEffect,useRef,useState,type FormEvent,type ReactNode } from "react";
import { categories,highlights,tools } from "@/lib/catalog";
import type { Room } from "@/server/community";
import type { Sponsor,Placement } from "@/server/sponsors";
import type { TezSettings } from "@/server/settings";
import { isHomeSlotCount,saveOwnerChange } from "@/lib/owner-save";
import { MAX_PUBLIC_CONTACT_LINKS,MAX_PUBLIC_CONTACT_URL_LENGTH,type PublicContactSettings } from "@/lib/contact-destinations";
import { prepareSponsorLogo,SPONSOR_LOGO_ACCEPT } from "@/lib/sponsor-logo";
import { DEFAULT_SPONSOR_DAYS,SPONSOR_DAY_MS,localSponsorTime,toSponsorUtc,validSponsorDuration,type SponsorPublicationMode } from "@/lib/sponsor-publication";

type State = {
  rooms:Room[];
  homeSlots:number;
  inquiries:{slot:number|null;requested_from:string|null;requested_until:string|null;id:string;email:string;message:string;placement:string;created_at:string}[];
  sponsors:(Sponsor & {impressions:string;clicks:string})[];
  reports:{id:string;body:string;reason:string;username:string;room_slug:string;author_id:string}[];
  tools:{slug:string;enabled:boolean;featured:boolean|null}[];
  categories:{slug:string;enabled:boolean}[];
  content:{key:string;value:string}[];
  contact:PublicContactSettings;
  audit:{id:string;action:string;subject:string;created_at:string}[];
  metrics:{profiles:string;messages:string;rooms:string};
  usage:{day:string;reserved:number;succeeded:number;failed:number;cancelled:number;input_tokens:string;output_tokens:string;estimated_microusd:string}[];
  tez:TezSettings;
  providers:{id:string;models:string[]}[];
};
const sections = ["Overview","Catalog","Community","Sponsors","Tez","Public pages","Audit"] as const;
type Section = typeof sections[number];
type Submit = (data:Record<string,unknown>)=>Promise<boolean>;
const term = (value:FormDataEntryValue|null) => Number(value);
function field(name:string,label:string,value = "",type = "text",required = false) {
  return <label className="field"><span>{label}</span><input name={name} defaultValue={value} type={type} required={required} step={type === "number" ? "any" : undefined}/></label>;
}
function check(name:string,label:string,value:boolean) {
  return <label className="check-field"><input type="checkbox" name={name} defaultChecked={value}/>{label}</label>;
}
function Editor({ title,children,onSave,saveDisabled=false,saveLabel="Save" }: { title:string;children:ReactNode;onSave:(data:FormData)=>void;saveDisabled?:boolean;saveLabel?:string }) {
  return <details className="panel owner-editor"><summary>{title}</summary><form className="stack-form" onSubmit={event => { event.preventDefault();if(!saveDisabled)onSave(new FormData(event.currentTarget)); }}>{children}<button className="button button-primary" type="submit" disabled={saveDisabled}>{saveLabel}</button></form></details>;
}
function ContactEditor({settings,submit}:{settings:PublicContactSettings;submit:Submit}){
  const initial=settings.links.map((link,id)=>({id,value:link.url}));
  const [links,setLinks]=useState(initial);
  const nextId=useRef(initial.length);
  return <form className="panel stack-form owner-editor" aria-labelledby="public-contact-editor-title" onSubmit={event=>{
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    void submit({action:"public-contact",email:data.get("publicEmail"),urls:links.map(link=>link.value)});
  }}>
    <h2 id="public-contact-editor-title">Public contact details</h2>
    <p>These details appear on the public Contact page. This does not change your owner sign-in email.</p>
    <label className="field"><span>Public contact email</span><input name="publicEmail" type="email" defaultValue={settings.email} maxLength={254} required/></label>
    <p>Use up to {MAX_PUBLIC_CONTACT_LINKS} public HTTPS links. LinkedIn is listed first when added. Do not paste links with private access tokens. GitHub links aren’t displayed on Contact.</p>
    {links.map((link,index)=><div className="field-grid" key={link.id}>
      <label className="field"><span>Contact link {index+1}</span><input type="url" value={link.value} maxLength={MAX_PUBLIC_CONTACT_URL_LENGTH} required
        onChange={event=>{const value=event.currentTarget.value;setLinks(rows=>rows.map(row=>row.id===link.id?{...row,value}:row));}}/></label>
      <div className="processor-actions"><button type="button" className="button button-outline" aria-label={"Remove contact link "+(index+1)}
        onClick={()=>setLinks(rows=>rows.filter(row=>row.id!==link.id))}>Remove link</button></div>
    </div>)}
    <div className="processor-actions">
      <button type="button" className="button button-outline" disabled={links.length>=MAX_PUBLIC_CONTACT_LINKS}
        onClick={()=>{const id=nextId.current++;setLinks(rows=>rows.length<MAX_PUBLIC_CONTACT_LINKS?[...rows,{id,value:""}]:rows);}}>Add contact link</button>
      <button type="submit" className="button button-primary">Save contact details</button>
    </div>
  </form>;
}
function SponsorEditor({ campaign,submit,capacity,request,busy=false }: { capacity:number; busy?:boolean; request?:State["inquiries"][number]; campaign?:State["sponsors"][number];submit:Submit }) {
  const [place,setPlace]=useState(campaign?.placement??request?.placement??"home");
  const [mode,setMode]=useState<SponsorPublicationMode>(campaign?"keep":"now");
  const [logo,setLogo] = useState(campaign?.logo ?? "");
  const [issue,setIssue] = useState("");
  const [processing,setProcessing]=useState(false);
  const logoBusy=useRef(false);
  async function selectLogo(file:File | undefined) {
    if(!file||logoBusy.current)return;
    logoBusy.current=true;
    setProcessing(true);
    setIssue("");
    try{setLogo(await prepareSponsorLogo(file));}
    catch(error){setIssue(error instanceof Error?error.message:"Couldn’t prepare this logo.");}
    finally{logoBusy.current=false;setProcessing(false);}
  }
  const homeSlots=Math.max(capacity,campaign?.slot??0);
  const previousDays=campaign?Math.ceil((Date.parse(campaign.ends_at)-Date.parse(campaign.starts_at))/SPONSOR_DAY_MS):0;
  const publishDays=validSponsorDuration(previousDays)?previousDays:DEFAULT_SPONSOR_DAYS;
  const durations=[...new Set([1,3,7,14,30,90,publishDays])].sort((a,b)=>a-b);
  const actionLabel=mode==="now"?"Publish now":mode==="schedule"?"Schedule campaign":mode==="paused"?"Save paused":"Save changes";
  const status=!campaign?.active?"Paused":Date.parse(campaign.ends_at)<=Date.now()?"Ended":Date.parse(campaign.starts_at)>Date.now()?"Scheduled":"Live";
  function save(data:FormData){
    if(logoBusy.current)return;
    setIssue("");
    const payload:Record<string,unknown>={action:"sponsor",id:campaign?.id,name:data.get("name"),description:data.get("description"),
      destination:data.get("destination"),slot:Number(data.get("slot")),placement:place,publication:mode,logo};
    try{
      if(mode==="now")payload.duration_days=Number(data.get("duration_days"));
      if(mode==="schedule"){
        payload.starts_at=toSponsorUtc(data.get("starts_at"));
        payload.ends_at=toSponsorUtc(data.get("ends_at"));
      }
      void submit(payload).then(ok=>{if(ok&&campaign)setMode("keep");});
    }catch(issue){setIssue(issue instanceof Error?issue.message:"Check the campaign dates.");}
  }
  async function removeSponsor() {
    if(!campaign?.active||busy||!window.confirm('Remove "'+campaign.name+'" from public placements? The slot and campaign history will be kept. You can publish it again later.'))return;
    if(await submit({action:"unpublish-sponsor",id:campaign.id}))setMode("keep");
  }
  return <Editor title={campaign ? campaign.name + " · " + campaign.impressions + " views · " + campaign.clicks + " clicks" : "New sponsor campaign"} saveDisabled={busy||processing||(place==="home"&&!homeSlots)} saveLabel={actionLabel} onSave={save}>
    {campaign && <div className="sponsor-card"><div><small>Sponsored · {campaign.placement} {campaign.slot&&" · Slot "+campaign.slot}</small><h2>{campaign.name}</h2><p>{campaign.description}</p></div><span>{status}</span></div>}
    {campaign?.active && <div className="processor-actions"><button type="button" className="button destructive" disabled={busy} onClick={()=>void removeSponsor()}>Remove sponsor</button></div>}
    <div className="field-grid">{field("name","Sponsor name",campaign?.name,"text",true)}{field("destination","HTTPS destination",campaign?.destination,"url",true)}
    {field("description","Description",campaign?.description)}<label className="field"><span>Placement</span><select name="placement" value={place} onChange={e=>setPlace(e.target.value)}>{(["home","category","tool","community"] satisfies Placement[]).map(item => <option key={item}>{item}</option>)}</select></label>
    {place==="home" && (homeSlots ? <label className="field"><span>Homepage slot</span><select name="slot" required defaultValue={campaign?.slot??Math.min(request?.slot??1,homeSlots)}>{Array.from({length:homeSlots},(_,i)=><option value={i+1} key={i}>Slot {i+1}{i===0?" · Featured":""}</option>)}</select></label>:<p className="muted">Homepage slots are off. Add a slot above or choose a different placement.</p>)}
    {place!=="home" && <p className="muted">This placement does not appear on the homepage.</p>}
    <label className="field"><span>Publishing</span><select value={mode} onChange={event=>setMode(event.target.value as SponsorPublicationMode)}>
      {campaign && <option value="keep">Keep current status and dates</option>}
      <option value="now">Publish now</option><option value="schedule">Schedule</option><option value="paused">Save paused</option>
    </select></label>
    {mode==="now" && <><label className="field"><span>Show for</span><select name="duration_days" defaultValue={publishDays}>{durations.map(days=><option value={days} key={days}>{days} {days===1?"day":"days"}</option>)}</select></label><p className="muted">Starts when you publish; no start or end time needed.</p></>}
    {mode==="schedule" && <>
      {field("starts_at","Start (your local time)",localSponsorTime(campaign?.active ? campaign.starts_at : request?.requested_from),"datetime-local",true)}
      {field("ends_at","End (your local time)",localSponsorTime(campaign?.active ? campaign.ends_at : request?.requested_until),"datetime-local",true)}
      <p className="muted">Uses your browser time zone ({Intl.DateTimeFormat().resolvedOptions().timeZone}) and saves in UTC.</p>
    </>}
    {mode==="paused" && <p className="muted">Saves without showing the ad. You can publish it later.</p>}
    <label className="field"><span>Optional logo</span><input type="file" accept={SPONSOR_LOGO_ACCEPT} disabled={processing} onChange={event => {const file=event.currentTarget.files?.[0];event.currentTarget.value="";void selectLogo(file);}}/><small>JPEG, PNG or WebP up to 10 MB. Resized on this device to a JPEG over a white background before saving.</small></label></div>
    {logo && <div className="processor-actions"><img src={logo} alt="Sponsor logo preview" width="40" height="40"/><button type="button" className="button button-outline action-small" disabled={processing} onClick={() => {setLogo("");setIssue("");}}>Remove logo</button></div>}
    {processing && <p role="status">Preparing logo…</p>}
    {issue && <p className="form-error" role="alert">{issue}</p>}
  </Editor>;
}
function RoomEditor({ room,submit }: { room?:Room;submit:Submit }) {
  return <Editor title={room?.title ?? "New public room"} onSave={data => void submit({action:"room",slug:room?.slug ?? data.get("slug"),title:data.get("title"),description:data.get("description"),active:data.has("active")})}>
    {!room && field("slug","Room slug","","text",true)}{field("title","Room name",room?.title,"text",true)}{field("description","Description",room?.description)}{check("active","Open to the public",room?.active ?? true)}
  </Editor>;
}
function TezEditor({ state,submit }: { state:State;submit:Submit }) {
  const initial = state.providers.find(item => item.id === state.tez.provider);
  const [provider,setProvider] = useState(initial?.id ?? "");
  const models = state.providers.find(item => item.id === provider)?.models ?? [];
  return <><Editor title="Tez controls" onSave={data => void submit({
    action:"tez",enabled:data.has("enabled"),general:data.has("general"),provider:data.get("provider"),model:data.get("model"),prompts:data.get("prompts"),
    dailyRequests:term(data.get("dailyRequests")),inputPrice:term(data.get("inputPrice")),outputPrice:term(data.get("outputPrice"))
  })}>
    <div className="field-grid">{check("enabled","Enable Tez",state.tez.enabled)}{check("general","Enable general AI",state.tez.general)}
      <label className="field"><span>Server-configured provider</span><select name="provider" value={provider} onChange={event => setProvider(event.target.value)}><option value="">Tool guidance only</option>{state.providers.map(item => <option key={item.id}>{item.id}</option>)}</select></label>
      <label className="field"><span>Model</span><select key={provider} name="model" defaultValue={models.includes(state.tez.model) ? state.tez.model : models[0] ?? ""}>{models.length ? models.map(item => <option key={item}>{item}</option>) : <option value="">No model</option>}</select></label>
      {field("dailyRequests","Daily request limit",String(state.tez.dailyRequests),"number",true)}
      {field("inputPrice","USD per 1M input tokens",String(state.tez.inputPrice),"number",true)}
      {field("outputPrice","USD per 1M output tokens",String(state.tez.outputPrice),"number",true)}
    </div><label className="field"><span>Suggested prompts, one per line</span><textarea name="prompts" defaultValue={state.tez.prompts.join("\n")} rows={4}/></label>
   </Editor><div className="panel info-panel"><h2>Daily model usage</h2><p>Estimated costs use tokens reported by the provider and the current configured rates for each completed request.</p>{state.usage.length ? <div className="result-table"><table><thead><tr>{["UTC date","Requests","Success","Errors","Stopped","Input","Output","Est. USD"].map(item => <th scope="col" key={item}>{item}</th>)}</tr></thead><tbody>{state.usage.map(item => <tr key={item.day}><td>{item.day}</td><td>{item.reserved}</td><td>{item.succeeded}</td><td>{item.failed}</td><td>{item.cancelled}</td><td>{item.input_tokens}</td><td>{item.output_tokens}</td><td>{(Number(item.estimated_microusd)/1_000_000).toFixed(4)}</td></tr>)}</tbody></table></div> : <p>No inference requests to show.</p>}</div></>;
}

export function Owner({ signedIn,enrollmentEnabled,passwordOnly }: { signedIn:boolean;enrollmentEnabled:boolean;passwordOnly:boolean }) {
  const [setup,setSetup]=useState<{factorId:string;secret:string}>();
  const [booking,setBooking]=useState<State["inquiries"][number]>();
  const [filter,setFilter] = useState("");
  const [access,setAccess] = useState(signedIn);
  const [state,setState] = useState<State|null>(null);
  const [section,setSection] = useState<Section>("Overview");
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [busy,setBusy] = useState(false);
  const busyRef = useRef(false);
  const [needsReload,setNeedsReload] = useState(false);
  const [sponsorDraftVersion,setSponsorDraftVersion] = useState(0);
  const refresh = useCallback(async () => {
    const result = await fetch("/api/owner");
    const data = await result.json();
    if (result.status === 403) { setAccess(false);setState(null); }
    if (!result.ok) throw new Error(data.error || "Could not load owner data.");
    setState(data);setNeedsReload(false);
  },[]);
  useEffect(() => { if (access) void refresh().catch(issue => setError(issue.message)); },[access,refresh]);
  const submit:Submit = async data => {
    if (busy || busyRef.current || (needsReload && data.action !== "logout")) return false;
    busyRef.current=true;setBusy(true);setError("");setNotice("");
    try {
      const shouldReload=data.action!=="login"&&data.action!=="logout";
      const outcome=await saveOwnerChange(async()=>{
        const result = await fetch("/api/owner",{ method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data) });
        const message = await result.json();
        if (!result.ok) throw new Error(message.error || "Action could not be saved.");
      },shouldReload?refresh:undefined);
      if (data.action === "login") setAccess(true);
      else if (data.action === "logout") { setAccess(false);setState(null);setNeedsReload(false); }
      else if(outcome==="saved_needs_reload"){setNeedsReload(true);setNotice("Change saved.");}
      else setNotice("Change saved.");
      return true;
    } catch (issue) { setError(issue instanceof Error ? issue.message : "Action could not be saved.");return false; }
    finally { busyRef.current=false;setBusy(false); }
  };
  function login(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form=event.currentTarget,data=new FormData(form);
    void submit({action:"login",email:String(data.get("email")).trim(),password:String(data.get("password")),code:passwordOnly?undefined:String(data.get("code")).replace(/\s/g,""),factorId:passwordOnly?undefined:setup?.factorId}).then(ok=>{if(ok){form.reset();setSetup(undefined);}});
  }
  async function enroll(form:HTMLFormElement){
    if(busy||passwordOnly||!enrollmentEnabled||setup)return;
    if(!form.querySelector<HTMLInputElement>('[name="email"]')?.reportValidity()||!form.querySelector<HTMLInputElement>('[name="password"]')?.reportValidity())return;
    const data=new FormData(form);
    setBusy(true);setError("");
    try{
      const result=await fetch("/api/owner",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"enroll",email:data.get("email"),password:data.get("password")})});
      const value=await result.json();
      if(!result.ok||!value.factorId||!value.secret)throw new Error(value.error||"Could not enroll your authenticator.");
      setSetup({factorId:value.factorId,secret:value.secret});
    }catch(issue){setError(issue instanceof Error?issue.message:"Could not enroll your authenticator.");}
    finally{
      const password=form.querySelector<HTMLInputElement>('[name="password"]');if(password)password.value="";
      setBusy(false);
    }
  }
  if (!access) return <form className="panel stack-form owner-login" onSubmit={login}>
    <h2>Owner sign-in</h2><p>{passwordOnly?"Use the email and password for your owner account.":"Use the email and password for your owner account, plus the current six digits from your authenticator."}</p>
    <label className="field"><span>Owner email</span><input type="email" name="email" maxLength={254} autoComplete="username" required/></label>
    <label className="field"><span>Password</span><input type="password" name="password" maxLength={512} autoComplete="current-password" required/></label>
    {!passwordOnly&&enrollmentEnabled&&!setup&&<button className="button button-outline" type="button" disabled={busy} onClick={event=>{if(event.currentTarget.form)void enroll(event.currentTarget.form);}}>Set up authenticator</button>}
    {!passwordOnly&&setup&&<div className="panel info-panel"><h3>Add Noxtez Owner to your authenticator</h3><p>Choose manual setup or enter a setup key. Select time based, SHA-1, six digits, and 30 seconds if asked. Never share this key. Then re-enter your password and enter the code below to finish.</p><label className="field"><span>Authenticator setup key</span><input readOnly value={setup.secret} autoComplete="off" spellCheck={false}/></label></div>}
    {!passwordOnly&&<label className="field"><span>Authenticator code</span><input name="code" type="text" inputMode="numeric" onChange={e=>{e.target.value=e.target.value.replace(/\s/g,"")}} pattern="[0-9]{6}" required autoComplete="one-time-code"/></label>}
    {error && <p role="alert" className="form-error">{error}</p>}
    <button className="button button-primary" type="submit" disabled={busy}>Sign in</button>
  </form>;
  return <div className="owner-view"><div className="owner-nav"><nav aria-label="Owner sections">{sections.map(item => <button key={item} className="button button-outline" aria-pressed={section===item} onClick={() => { setSection(item);setNotice("");setError(""); }}>{item}</button>)}</nav><button className="button button-outline action-small" onClick={() => void submit({action:"logout"})}>Sign out</button></div>
    {error && <p role="alert" className="form-error">{error}</p>}{notice && <p role="status" className="muted">{notice}</p>}
    {needsReload && <div className="panel info-panel"><p role="status">Your change was saved, but the dashboard couldn’t reload. Reload the dashboard before making another change.</p><button type="button" className="button button-outline action-small" disabled={busy} onClick={async()=>{if(busyRef.current)return;busyRef.current=true;setBusy(true);setError("");try{await refresh();}catch(issue){setError(issue instanceof Error?issue.message:"Could not reload the dashboard.");}finally{busyRef.current=false;setBusy(false);}}}>Reload dashboard</button></div>}
    {!state ? <p className="muted" role="status">{error ? <button className="button button-outline action-small" onClick={() => void refresh().catch(issue => setError(issue.message))}>Retry loading</button> : "Loading owner data…"}</p> :
    <fieldset className="owner-content" disabled={busy || needsReload}><legend className="sr-only">{section}</legend>
      {section === "Overview" && <div className="owner-metrics">{Object.entries(state.metrics).map(([key,value]) => <div className="panel info-panel" key={key}><b>{value}</b><span>{key}</span></div>)}</div>}
      {section === "Catalog" && <>
        {categories.map(category => <Editor key={category.id} title={category.name} onSave={data => void submit({ action:"category",slug:category.id,enabled:data.has("enabled") })}>
          {check("enabled","Show category and its tools",state.categories.find(item => item.slug===category.id)?.enabled ?? true)}
        </Editor>)}
        <label className="field"><span>Search tools to manage</span><input type="search" value={filter} onChange={event=>{setFilter(event.target.value);}}/></label>
        {tools.filter(tool=>tool.title.toLowerCase().includes(filter.toLowerCase()) || tool.id.includes(filter.toLowerCase())).map(tool => {
          const settings = state.tools.find(item => item.slug === tool.id);
          return <Editor key={tool.id} title={tool.title} onSave={data => void submit({action:"tool",slug:tool.id,enabled:data.has("enabled"),featured:data.has("featured")})}>
            {check("enabled","Enabled in public catalog",settings?.enabled ?? true)}{check("featured","Featured on homepage",settings?.featured ?? highlights.includes(tool.id))}
          </Editor>;
        })}
      </>}
      {section === "Community" && <><RoomEditor submit={submit}/>{state.rooms.map(room => <RoomEditor key={room.slug} room={room} submit={submit}/>)}
        <h2>Open abuse reports</h2>{state.reports.length ? state.reports.map(report => <article className="panel info-panel" key={report.id}><b>@{report.username} in #{report.room_slug}</b><blockquote>{report.body}</blockquote><p>{report.reason}</p><div className="processor-actions">{["dismiss","hide","suspend"].map(resolution => <button key={resolution} className="button button-outline" onClick={() => void submit({action:"review-report",id:report.id,resolution})}>{resolution === "dismiss" ? "Dismiss report" : resolution === "hide" ? "Hide message" : "Suspend identity"}</button>)}</div></article>) : <p className="muted">No open reports.</p>}
        <Editor title="Set an identity’s suspension status" onSave={data => void submit({action:"suspend",id:data.get("id"),suspended:data.has("suspended")})}>{field("id","Profile ID","","text",true)}{check("suspended","Suspended",true)}</Editor>
      </>}
      {section === "Sponsors" && <><div className="slot-overview">{["home","category","tool","community"].map(slot=> <div key={slot} className="panel info-panel"><b>{slot}</b><p>{state.sponsors.filter(item=>item.placement===slot && item.active && +new Date(item.starts_at)<=Date.now() && +new Date(item.ends_at)>Date.now()).length} active now</p></div>)}</div><form className="panel capacity-form" aria-label="Homepage ad slots" onSubmit={event=>{event.preventDefault();const input=event.currentTarget.elements.namedItem("count");const count=input instanceof HTMLInputElement?input.valueAsNumber:NaN;if(!isHomeSlotCount(count)){setError("Choose 0 to 24 homepage slots.");return;}void submit({action:"home-slots",count});}}>
<label className="field"><span>Homepage slots (0–24)</span><input key={state.homeSlots} type="number" name="count" min={0} max={24} step={1} required defaultValue={state.homeSlots}/></label>
<button className="button button-primary" type="button" disabled={busy || state.homeSlots >= 24} onClick={() => void submit({action:"home-slots",count:state.homeSlots+1})}>Add ad slot</button>
<button className="button button-outline" type="submit" disabled={busy}>Update slots</button><small>{state.homeSlots} {state.homeSlots === 1 ? "slot" : "slots"} on the homepage. Add one slot or enter a new total. Zero hides the board.</small></form>
<h2>Sponsorship inbox</h2>{!state.inquiries.length && <p className="muted">No new inquiries.</p>}{state.inquiries.map(item=><article className="panel info-panel" key={item.id}><div><b>{item.email} · {item.placement} {item.slot && " · Slot "+item.slot}</b>{item.requested_from && <p>{item.requested_from} to {item.requested_until} UTC</p>}<p>{item.message}</p><small>{new Date(item.created_at).toLocaleDateString()}</small></div><button className="button button-outline" onClick={()=>{setBooking(item);requestAnimationFrame(()=>{const el=document.querySelector<HTMLDetailsElement>(".book-editor details");if(el){el.open=true;el.scrollIntoView({block:"center"});}});}}>Prepare booking</button><button className="button destructive" disabled={busy} onClick={()=>{if(window.confirm("Permanently remove this inquiry?"))void submit({action:"delete-inquiry",id:item.id});}}>Delete inquiry</button></article>)}<div className="book-editor"><SponsorEditor capacity={state.homeSlots} key={(booking?.id??"new")+":"+sponsorDraftVersion} submit={async data=>{const ok=await submit(data);if(ok){setBooking(undefined);setSponsorDraftVersion(version=>version+1);}return ok;}} request={booking}/></div>{state.sponsors.map(campaign => <SponsorEditor capacity={state.homeSlots} key={campaign.id} campaign={campaign} submit={submit} busy={busy||needsReload}/>)}</>}
      {section === "Tez" && <TezEditor state={state} submit={submit}/>}
      {section === "Public pages" && <ContactEditor key={JSON.stringify(state.contact)} settings={state.contact} submit={submit}/>}
      {section === "Public pages" && ["about","privacy","terms","contact"].map(page => <Editor key={page} title={page[0].toUpperCase()+page.slice(1)} onSave={data => void submit({ action:"content",page,text:data.get("text") })}><label className="field"><span>Additional public text</span><textarea name="text" maxLength={2500} rows={6} defaultValue={state.content.find(item => item.key==="page:"+page)?.value ?? ""}/></label></Editor>)}
      {section === "Audit" && <div className="panel info-panel result-table"><h2>Owner audit log</h2><table><thead><tr><th scope="col">Time</th><th scope="col">Action</th><th scope="col">Subject</th></tr></thead><tbody>{state.audit.map(row => <tr key={row.id}><td>{new Date(row.created_at).toLocaleString()}</td><td>{row.action}</td><td>{row.subject}</td></tr>)}</tbody></table></div>}
    </fieldset>}
  </div>;
}

