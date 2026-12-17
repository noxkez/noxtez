import { NextResponse } from "next/server";
import { getDb,databaseConfigured } from "@/server/db";
import { apiError,HttpError,rateLimit,requireOrigin,response,sourceKey,uuid } from "@/server/http";
import { recordSponsor,secureDestination } from "@/server/sponsors";

type Context = { params:Promise<{id:string}> };
export async function GET(request:Request,{params}:Context) {
  try {
    if (!databaseConfigured()) throw new HttpError(404,"This campaign is unavailable.");
    const db = await getDb(), id = uuid((await params).id);
    await rateLimit(db,"sponsor-click",sourceKey(request),300,60);
    const sponsor = await recordSponsor(db,id,"click");
    if (!sponsor) throw new HttpError(404,"This campaign has ended.");
    const redirect = NextResponse.redirect(secureDestination(sponsor.destination),302);
    redirect.headers.set("Cache-Control","no-store");
    redirect.headers.set("Referrer-Policy","no-referrer");
    return redirect;
  } catch (error) { return apiError(error); }
}
export async function POST(request:Request,{params}:Context) {
  try {
    requireOrigin(request);
    if (!databaseConfigured()) throw new HttpError(404,"This campaign is unavailable.");
    const db = await getDb(), id = uuid((await params).id);
    await rateLimit(db,"sponsor-view",sourceKey(request),300,60);
    return response({ recorded:Boolean(await recordSponsor(db,id,"impression")) });
  } catch (error) { return apiError(error); }
}

