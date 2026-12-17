import { randomUUID } from "node:crypto";
import { getDb } from "@/server/db";
import { apiError,body,HttpError,rateLimit,requireOrigin,response,sourceKey,string } from "@/server/http";
import { homeCapacity,slotNumber,ensureFree,placements } from "@/server/sponsors";

export async function POST(request:Request){
  try{
    requireOrigin(request);
    const data=await body(request,6000);
    const email=string(data.email,"Email",5,254), message=string(data.message,"Message",10,1000);
    const placement=placements.find(slot=>slot===data.placement);
    if(!placement||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new HttpError(400,"Enter a valid contact email and placement.");
    const db=await getDb();
    await rateLimit(db,"inquiries",sourceKey(request),5,3600);
    const slot=placement==="home"&&data.slot ? slotNumber(data.slot,await homeCapacity(db)) : null;
    const from=String(data.from??""),until=String(data.until??"");
    if(slot||from||until){
      const valid=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
      if(!valid(from)||!valid(until)||from>=until||until<=new Date().toISOString().slice(0,10))throw new HttpError(400,"Choose a valid date range with a future end date.");
      if(slot)await ensureFree(db,slot,from+"T00:00:00Z",until+"T00:00:00Z");
    }
    await db.query("INSERT INTO noxtez.inquiries(id,email,message,placement,slot,requested_from,requested_until) VALUES($1,$2,$3,$4,$5,$6,$7)",[randomUUID(),email,message,placement,slot,from||null,until||null]);
    return response({ok:true},201);
  }catch(e){return apiError(e);}
}
