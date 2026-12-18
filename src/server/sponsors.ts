import { connection } from "next/server";
import { databaseConfigured,getDb,type Database } from "./db";
import { publicDatabaseRead } from "./public-db";
import { HttpError,string } from "./http";

export const placements = ["home","category","tool","community"] as const;
export type Placement = typeof placements[number];
export type Sponsor = { id:string; slot:number|null; name:string; description:string; logo:string; destination:string; placement:Placement; starts_at:string; ends_at:string; active:boolean };
export function secureDestination(value:unknown) {
  try {
    const url = new URL(string(value,"Destination",8,500));
    if (url.protocol !== "https:" || url.username || url.password || !url.hostname.includes(".")) throw new Error();
    return url.href;
  } catch { throw new HttpError(400,"Enter a valid HTTPS destination without credentials."); }
}
const publicSponsorByPlacement = new Map(placements.map(placement=>[placement,
  publicDatabaseRead("sponsor_lookup_unavailable",async()=>{
    const [sponsor] = await (await getDb()).query<Sponsor>(
      "SELECT id,name,description,logo,placement FROM noxtez.sponsors WHERE active AND placement=$1 AND starts_at <= now() AND ends_at > now() ORDER BY starts_at DESC,id LIMIT 1",[placement]);
    return sponsor ?? null;
  },()=>null as Sponsor|null),
]));
export async function currentSponsor(placement:Placement) {
  if (!databaseConfigured()) return null;
  await connection();
  return publicSponsorByPlacement.get(placement)?.() ?? null;
}
export async function recordSponsor(db:Database,id:string,event:"impression"|"click") {
  const [result] = await db.query<{destination:string}>(
    "WITH live AS (SELECT id,destination FROM noxtez.sponsors WHERE id=$1 AND active AND starts_at <= now() AND ends_at > now()), " +
    "tracked AS (INSERT INTO noxtez.sponsor_metrics(sponsor_id,day,impressions,clicks) SELECT id,(now() AT TIME ZONE 'UTC')::date,$2,$3 FROM live " +
    "ON CONFLICT(sponsor_id,day) DO UPDATE SET impressions=noxtez.sponsor_metrics.impressions+excluded.impressions, clicks=noxtez.sponsor_metrics.clicks+excluded.clicks) SELECT destination FROM live",
    [id,event === "impression" ? 1 : 0,event === "click" ? 1 : 0]);
  return result;
}


export async function homeCapacity(db:Database,lock=false) {
  const [row]=await db.query<{value:number}>("SELECT value FROM noxtez.settings WHERE key='home-slots'"+(lock?" FOR UPDATE":""));
  return Number(row?.value??5);
}
export type PublicSponsorBoard = {capacity:number|null;ads:Sponsor[]};
const readPublicBoard=publicDatabaseRead<PublicSponsorBoard>("public_sponsor_board_unavailable",async()=>{
  const db=await getDb();
  const capacity=await homeCapacity(db);
  if(capacity===0)return {capacity,ads:[]};
  const ads=await db.query<Sponsor>("SELECT DISTINCT ON (slot) id,slot,name,description,logo,placement FROM noxtez.sponsors WHERE active AND placement='home' AND slot <= $1 AND starts_at<=now() AND ends_at>now() ORDER BY slot,starts_at DESC,id",[capacity]);
  return {capacity,ads};
},()=>({capacity:null,ads:[]}));
export async function publicBoard():Promise<PublicSponsorBoard>{
  if(!databaseConfigured()) return {capacity:5,ads:[] as Sponsor[]};
  await connection();
  // Never advertise unverified availability during a database outage.
  return readPublicBoard();
}
export function slotNumber(raw:unknown,capacity:number){
  const slot=Number(raw);
  if(!Number.isInteger(slot)||slot<1||slot>capacity)throw new HttpError(400,"Choose an available homepage slot.");
  return slot;
}
export async function ensureFree(db:Database,slot:number,from:string,until:string,except:string|null=null){
  const rows=await db.query("SELECT id FROM noxtez.sponsors WHERE active AND placement='home' AND slot=$1 AND starts_at<$3 AND ends_at>$2 AND ($4::uuid IS NULL OR id<>$4) LIMIT 1",[slot,from,until,except]);
  if(rows.length) throw new HttpError(409,"This slot is already booked for those dates. Select different dates or another slot.");
}
