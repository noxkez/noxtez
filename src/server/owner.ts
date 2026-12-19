import { randomUUID } from "node:crypto";
import { categories,getTool,highlights } from "@/lib/catalog";
import { isHomeSlotCount } from "@/lib/owner-save";
import { DEFAULT_SPONSOR_DAYS,SPONSOR_DAY_MS,validSponsorDuration } from "@/lib/sponsor-publication";
import { rooms } from "./community";
import type { Database } from "./db";
import { bigint,bool,HttpError,slug,string,uuid } from "./http";
import { homeCapacity,ensureFree,slotNumber,placements,secureDestination } from "./sponsors";
import { configuredProviders,readTezSettings } from "./settings";
import { parsePublicContactUpdate,PUBLIC_CONTACT_KEY,readContactSettings } from "./contact-settings";

export async function ownerState(db:Database) {
  const [roomList,sponsors,reports,tools,categories,content,audit,usage,metrics,tez,inquiries,homeSlots,contact] = await Promise.all([
    rooms(db,true),
    db.query("SELECT s.id,s.slot,s.placement,s.name,s.description,s.logo,s.destination,s.starts_at::text,s.ends_at::text,s.active,coalesce(sum(m.impressions),0)::text AS impressions,coalesce(sum(m.clicks),0)::text AS clicks FROM noxtez.sponsors s LEFT JOIN noxtez.sponsor_metrics m ON m.sponsor_id=s.id GROUP BY s.id ORDER BY s.starts_at DESC LIMIT 100"),
    db.query("SELECT r.id::text,r.message_id::text,r.reason,r.created_at::text,m.body,m.room_slug,m.author_id,m.hidden,p.username FROM noxtez.reports r JOIN noxtez.messages m ON m.id=r.message_id JOIN noxtez.profiles p ON p.id=m.author_id WHERE r.reviewed_at IS NULL ORDER BY r.id DESC LIMIT 100"),
    db.query("SELECT slug,enabled,featured FROM noxtez.tool_settings"),
    db.query("SELECT slug,enabled FROM noxtez.category_settings"),
    db.query("SELECT key,value FROM noxtez.settings WHERE key LIKE 'page:%' ORDER BY key"),
    db.query("SELECT id::text,action,subject,created_at::text FROM noxtez.audit ORDER BY id DESC LIMIT 60"),
    db.query("SELECT day::text,reserved,succeeded,failed,cancelled,input_tokens::text,output_tokens::text,estimated_microusd::text FROM noxtez.tez_usage ORDER BY day DESC LIMIT 30"),
    db.query("SELECT (SELECT count(*) FROM noxtez.profiles)::text AS profiles,(SELECT count(*) FROM noxtez.messages WHERE NOT hidden)::text AS messages,(SELECT count(*) FROM noxtez.rooms WHERE active)::text AS rooms"),
    readTezSettings(),
    db.query("SELECT id,email,message,placement,slot,requested_from::text,requested_until::text,created_at::text FROM noxtez.inquiries ORDER BY created_at DESC LIMIT 100"),homeCapacity(db),readContactSettings(db)
  ]);
  return { rooms:roomList,sponsors,reports,tools,categories,content,audit,usage,metrics:metrics[0],tez,
    inquiries,homeSlots,contact,providers:Array.from(configuredProviders(),([id,entry]) => ({ id,models:entry.models })) };
}
function date(value:unknown,label:string) {
  const input = string(value,label,10,32);
  const result = new Date(input);
  if (!Number.isFinite(+result) || !/(?:Z|[+-]\d{2}:\d{2})$/u.test(input)) throw new HttpError(400,"Enter a UTC or offset timestamp for "+label.toLowerCase()+".");
  return result.toISOString();
}
function amount(value:unknown,label:string,max:number,integer = false) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < (integer ? 1 : 0) || value > max || (integer && !Number.isInteger(value))) throw new HttpError(400,label+" is outside the allowed range.");
  return value;
}
function logoValue(value:unknown) {
  const logo = string(value,"Logo",0,44_100);
  if (!logo) return "";
  if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/u.test(logo)) throw new HttpError(400,"Use a JPEG data URL or leave the logo empty.");
  const bytes = Buffer.from(logo.slice(23),"base64");
  if (bytes.length < 4 || bytes.length > 32_000 || bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255 || bytes.at(-2) !== 255 || bytes.at(-1) !== 217) throw new HttpError(400,"The logo must be a JPEG under 32 KB.");
  return logo;
}
const bumpAll = (db:Database) => db.query("UPDATE noxtez.rooms SET version=version+1 WHERE active");
export async function ownerAction(db:Database,data:Record<string,unknown>) {
  const action = string(data.action,"Action",1,28);
  return db.transaction(async tx => {
    let subject:string;
    if (action === "tool") {
      subject = string(data.slug,"Tool",1,48);
      if (!getTool(subject)) throw new HttpError(400,"Only tools implemented in the verified registry can be published.");
      const enabled = bool(data.enabled,"Enabled"), featured = bool(data.featured ?? highlights.includes(subject),"Featured");
      await tx.query("INSERT INTO noxtez.tool_settings(slug,enabled,featured) VALUES($1,$2,$3) ON CONFLICT(slug) DO UPDATE SET enabled=excluded.enabled,featured=excluded.featured",[subject,enabled,featured]);
    } else if (action === "category") {
      subject = string(data.slug,"Category",1,24);
      if (!categories.some(item => item.id === subject)) throw new HttpError(400,"Unknown category.");
      await tx.query("INSERT INTO noxtez.category_settings(slug,enabled) VALUES($1,$2) ON CONFLICT(slug) DO UPDATE SET enabled=excluded.enabled",[subject,bool(data.enabled,"Enabled")]);
    } else if (action === "room") {
      subject = slug(data.slug);
      await tx.query("INSERT INTO noxtez.rooms(slug,title,description,active) VALUES($1,$2,$3,$4) ON CONFLICT(slug) DO UPDATE SET title=excluded.title,description=excluded.description,active=excluded.active,version=noxtez.rooms.version+1",
        [subject,string(data.title,"Room name",1,48),string(data.description,"Description",0,160),bool(data.active,"Active")]);
    } else if (action === "delete-inquiry") {
      subject=uuid(data.id);
      await tx.query("DELETE FROM noxtez.inquiries WHERE id=$1",[subject]);
    } else if (action === "home-slots") {
      const count=data.count;
      if(!isHomeSlotCount(count))throw new HttpError(400,"Choose 0 to 24 homepage slots.");
      await homeCapacity(tx,true);
      const conflicts=await tx.query("SELECT id FROM noxtez.sponsors WHERE placement='home' AND slot>$1 AND active AND ends_at>now() LIMIT 1",[count]);
      if(conflicts.length)throw new HttpError(409,"Move or pause campaigns in the slots you want to remove.");
      subject=String(count);
      await tx.query("UPDATE noxtez.settings SET value=$1::jsonb WHERE key='home-slots'",[subject]);
    } else if (action === "unpublish-sponsor") {
      subject = uuid(data.id);
      const [campaign] = await tx.query<{id:string}>(
        "UPDATE noxtez.sponsors SET active=false WHERE id=$1 RETURNING id",[subject]);
      if (!campaign) throw new HttpError(404,"Sponsor campaign not found.");
    } else if (action === "sponsor") {
      subject = data.id ? uuid(data.id) : randomUUID();
      const placement = string(data.placement,"Placement",1,20);
      if (!placements.some(item => item === placement)) throw new HttpError(400,"Choose a valid placement.");
      const mode=data.publication;
      if(mode!==undefined && mode!=="now" && mode!=="schedule" && mode!=="paused" && mode!=="keep")throw new HttpError(400,"Choose a publishing action.");
      const [existing]=data.id ? await tx.query<{starts_at:string;ends_at:string;active:boolean}>(
        "SELECT starts_at::text,ends_at::text,active FROM noxtez.sponsors WHERE id=$1 FOR UPDATE",[subject]) : [];
      if(data.id&&!existing)throw new HttpError(404,"Sponsor campaign not found.");
      if(mode==="keep"&&!existing)throw new HttpError(400,"Choose when to publish the new campaign.");
      // Align automatic start with the same trusted database clock used by public visibility checks.
      const [clock]=await tx.query<{time_ms:string}>("SELECT floor(extract(epoch from now()) * 1000)::text AS time_ms");
      const now=Number(clock?.time_ms);
      let start:string,end:string,enabled:boolean;
      if(mode==="keep"||(mode==="paused"&&existing)){
        start=existing!.starts_at;end=existing!.ends_at;enabled=mode==="keep"&&existing!.active;
      }else if(mode==="now"||mode==="paused"){
        const days=mode==="paused"?DEFAULT_SPONSOR_DAYS:data.duration_days;
        if(!validSponsorDuration(days))throw new HttpError(400,"Choose a duration from 1 to 365 days.");
        start=new Date(now).toISOString();end=new Date(now+days*SPONSOR_DAY_MS).toISOString();enabled=mode==="now";
      }else{
        start=date(data.starts_at,"Start date");end=date(data.ends_at,"End date");
        if(start>=end)throw new HttpError(400,"The campaign must end after it starts.");
        enabled=mode==="schedule"||bool(data.active,"Active");
        if(mode==="schedule" && Date.parse(end)<=now)throw new HttpError(400,"The campaign must end in the future.");
      }
      const reserving=enabled&&Date.parse(end)>now;
      const slot=placement==="home" ? slotNumber(data.slot??1, reserving ? await homeCapacity(tx,true) : 24) : null;
      if(reserving && slot)await ensureFree(tx,slot,start,end,subject);
      await tx.query("INSERT INTO noxtez.sponsors(id,placement,name,description,logo,destination,starts_at,ends_at,active,slot) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT(id) DO UPDATE SET slot=excluded.slot,placement=excluded.placement,name=excluded.name,description=excluded.description,logo=excluded.logo,destination=excluded.destination,starts_at=excluded.starts_at,ends_at=excluded.ends_at,active=excluded.active",
        [subject,placement,string(data.name,"Sponsor name",1,80),string(data.description,"Sponsor description",0,220),logoValue(data.logo),secureDestination(data.destination),start,end,enabled,slot]);
    } else if (action === "review-report") {
      subject = bigint(data.id,"Report");
      const resolution = string(data.resolution,"Resolution",1,24);
      if (!["dismiss","hide","suspend"].includes(resolution)) throw new HttpError(400,"Invalid moderation resolution.");
      const [report] = await tx.query<{message_id:string}>("UPDATE noxtez.reports SET reviewed_at=now() WHERE id=$1 AND reviewed_at IS NULL RETURNING message_id::text",[subject]);
      if (!report) throw new HttpError(404,"Open report not found.");
      if (resolution === "hide") await tx.query("UPDATE noxtez.messages SET hidden=true WHERE id=$1",[report.message_id]);
      if (resolution === "suspend") await tx.query("UPDATE noxtez.profiles SET suspended=true WHERE id=(SELECT author_id FROM noxtez.messages WHERE id=$1)",[report.message_id]);
      if (resolution !== "dismiss") await bumpAll(tx);
      subject += "/" + resolution;
    } else if (action === "suspend") {
      subject = uuid(data.id);
      const [profile] = await tx.query("UPDATE noxtez.profiles SET suspended=$2 WHERE id=$1 RETURNING id",[subject,bool(data.suspended,"Suspended")]);
      if (!profile) throw new HttpError(404,"Profile not found.");
      await bumpAll(tx);
    } else if (action === "public-contact") {
      subject = PUBLIC_CONTACT_KEY;
      const contact = parsePublicContactUpdate(data);
      await tx.query("INSERT INTO noxtez.settings(key,value) VALUES($1,$2::jsonb) ON CONFLICT(key) DO UPDATE SET value=excluded.value",[subject,JSON.stringify(contact)]);
    } else if (action === "content") {
      subject = string(data.page,"Page",1,30);
      if (!["about","privacy","contact","terms"].includes(subject)) throw new HttpError(400,"Unknown public page.");
      const text = string(data.text,"Public page note",0,2500);
      await tx.query("INSERT INTO noxtez.settings(key,value) VALUES($1,$2::jsonb) ON CONFLICT(key) DO UPDATE SET value=excluded.value",["page:"+subject,JSON.stringify(text)]);
    } else if (action === "tez") {
      subject = "tez";
      const provider = string(data.provider,"Provider",0,30), model = string(data.model,"Model",0,120);
      const general = bool(data.general,"General AI");
      if ((general || provider || model) && !configuredProviders().get(provider)?.models.includes(model)) throw new HttpError(400,"Choose a model from a configured server-side provider.");
      const prompts = string(data.prompts,"Suggested prompts",0,900).split(/\r?\n/u).map(item => item.trim()).filter(Boolean);
      if (prompts.length > 8 || prompts.some(item => item.length > 100)) throw new HttpError(400,"Configure up to eight prompts with at most 100 characters each.");
      const settings = { enabled:bool(data.enabled,"Tez enabled"), general,provider,model,prompts,
        dailyRequests:amount(data.dailyRequests,"Daily request limit",10_000,true),
        inputPrice:amount(data.inputPrice,"Input price",10_000), outputPrice:amount(data.outputPrice,"Output price",10_000) };
      await tx.query("INSERT INTO noxtez.settings(key,value) VALUES('tez',$1::jsonb) ON CONFLICT(key) DO UPDATE SET value=excluded.value",[JSON.stringify(settings)]);
    } else throw new HttpError(400,"Unknown owner action.");
    await tx.query("INSERT INTO noxtez.audit(action,subject) VALUES($1,$2)",[action,subject]);
    return { ok:true };
  });
}

