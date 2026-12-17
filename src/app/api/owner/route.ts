import { cookies } from "next/headers";
import { getDb,databaseConfigured } from "@/server/db";
import { admin,adminConfigured,adminCookie,insertSession,requireAdmin,session,setSession,verifyOwner } from "@/server/auth";
import { apiError,body,hash,HttpError,rateLimit,requireOrigin,response,sourceKey,string } from "@/server/http";
import { ownerAction,ownerState } from "@/server/owner";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    if (!databaseConfigured() || !adminConfigured()) throw new HttpError(404,"Page not found.");
    const db = await getDb();
    await requireAdmin(db);
    return response(await ownerState(db));
  } catch (error) { return apiError(error); }
}
export async function POST(request:Request) {
  try {
    requireOrigin(request);
    if (!databaseConfigured() || !adminConfigured()) throw new HttpError(404,"Page not found.");
    const db = await getDb(), data = await body(request,49_000);
    if (data.action === "login") {
      if (await admin(db)) return response({ ok:true });
      await rateLimit(db,"owner-login",sourceKey(request),8,900);
      const key = string(data.key,"Owner key",1,256), code = string(data.code,"One-time code",6,6);
      const token = session();
      await db.transaction(async tx => {
        if (!await verifyOwner(tx,key,code)) throw new HttpError(401,"Owner key or one-time code is invalid.");
        await insertSession(tx,token,null,true);
        await tx.query("INSERT INTO noxtez.audit(action,subject) VALUES('owner-sign-in','owner')");
      });
      const result = response({ ok:true });
      setSession(result,request,adminCookie,token);
      return result;
    }
    await requireAdmin(db);
    if (data.action === "logout") {
      const token = (await cookies()).get(adminCookie)?.value;
      if (token) await db.query("DELETE FROM noxtez.sessions WHERE token_hash=$1 AND is_admin",[hash(token)]);
      const result = response({ ok:true });
      setSession(result,request,adminCookie,"");
      return result;
    }
    await rateLimit(db,"owner-action","owner",100,60);
    return response(await ownerAction(db,data));
  } catch (error) { return apiError(error); }
}

