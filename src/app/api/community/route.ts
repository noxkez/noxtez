import { randomUUID } from "node:crypto";
import { getDb,databaseConfigured } from "@/server/db";
import { guest,guestCookie,insertSession,requireGuest,session,setSession } from "@/server/auth";
import { blockList,communityAction,createProfile,deleteProfile,editProfile,messages,roomVersion,rooms } from "@/server/community";
import { apiError,bigint,body,HttpError,rateLimit,requireOrigin,response,slug,sourceKey,string } from "@/server/http";
export const dynamic = "force-dynamic";

export async function GET(request:Request) {
  try {
    if (!databaseConfigured()) return response({ available:false,rooms:[],me:null });
    const db = await getDb();
    const profile = await guest(db);
    const params = new URL(request.url).searchParams;
    if (params.get("profile") === "1") return response({available:true,me:profile,blocks:profile ? await blockList(db,profile.id) : []});
    if (!params.get("room")) return response({ available:true,rooms:await rooms(db),me:profile,blocks:profile ? await blockList(db,profile.id) : [] });
    const room = slug(params.get("room"));
    if (params.get("version") === "1") return response({ version:await roomVersion(db,room) });
    const before = params.get("before");
    return response(await messages(db,room,profile?.id ?? null,before ? bigint(before) : null,string(params.get("q"),"Search",0,100)));
  } catch (error) { return apiError(error); }
}

export async function POST(request:Request) {
  try {
    requireOrigin(request);
    if (!databaseConfigured()) throw new HttpError(503,"Community storage is not configured.");
    const db = await getDb();
    const data = await body(request,49_000);
    const current = await guest(db);
    if (data.action === "create") {
      if (current) throw new HttpError(409,"This browser already holds a community identity.");
      await rateLimit(db,"guest-create",sourceKey(request),10,3600);
      const token = session(), id = randomUUID();
      const profile = await db.transaction(async tx => {
        const created = await createProfile(tx,id,data);
        await insertSession(tx,token,id,false);
        return created;
      });
      const result = response({ me:profile },201);
      setSession(result,request,guestCookie,token);
      return result;
    }
    if (data.action === "delete") {
      if (!current) throw new HttpError(401,"A community identity is required.");
      if (data.username !== current.username) throw new HttpError(400,"Enter your username to confirm deletion.");
      await deleteProfile(db,current);
      const result = response({ ok:true });
      setSession(result,request,guestCookie,"");
      return result;
    }
    const profile = await requireGuest(db);
    const action = string(data.action,"Action",1,20);
    await rateLimit(db,"guest-action",profile.id,30,60);
    if (action === "edit") return response({ me:await editProfile(db,profile,data) });
    if (action === "send") await rateLimit(db,"guest-send",profile.id,12,60);
    if (action === "report") await rateLimit(db,"guest-report",profile.id,8,3600);
    return response(await communityAction(db,profile,data));
  } catch (error) { return apiError(error); }
}

