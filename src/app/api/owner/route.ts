import { cookies } from "next/headers";
import { getDb,databaseConfigured } from "@/server/db";
import { admin,adminConfigured,adminCookie,adminTokenHash,insertSession,requireAdmin,session,setSession } from "@/server/auth";
import { apiError,body,HttpError,rateLimit,requireOrigin,response,sourceKey,string } from "@/server/http";
import { ownerAuth,ownerAuthConfig } from "@/server/owner-supabase";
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
    if (data.action === "login" || data.action === "enroll") {
      const config=ownerAuthConfig()!;
      if(data.action==="enroll"&&!config.enrollment)throw new HttpError(404,"Page not found.");
      if (await admin(db)) return response({ ok:true });
      await rateLimit(db,"owner-auth",sourceKey(request),8,900);
      const email=string(data.email,"Owner email",3,254);
      // Passwords may contain leading/trailing whitespace: do not normalize them.
      const password=data.password;
      if(typeof password!=="string"||password.length<1||password.length>512)throw new HttpError(400,"Enter the owner password.");
      const creds={email,password};
      const auth=ownerAuth(config);
      if(data.action==="enroll")return response(await auth.enroll(creds));
      const code=config.passwordOnly?undefined:string(data.code,"One-time code",6,6);
      const factorId=config.passwordOnly||data.factorId===undefined?undefined:string(data.factorId,"Factor",36,36);
      await auth.verify(creds,code,factorId);
      const token=session();
      await db.transaction(async tx=>{
        await insertSession(tx,token,null,true);
        await tx.query("INSERT INTO noxtez.audit(action,subject) VALUES('owner-sign-in',$1)",[config.passwordOnly?"owner-password-only":"owner"]);
      });
      const result=response({ok:true});
      setSession(result,request,adminCookie,token);
      return result;
    }
    await requireAdmin(db);
    if (data.action === "logout") {
      const token = (await cookies()).get(adminCookie)?.value;
      const digest=token?adminTokenHash(token):null;
      if (digest) await db.query("DELETE FROM noxtez.sessions WHERE token_hash=$1 AND is_admin",[digest]);
      const result = response({ ok:true });
      setSession(result,request,adminCookie,"");
      return result;
    }
    await rateLimit(db,"owner-action","owner",100,60);
    return response(await ownerAction(db,data));
  } catch (error) { return apiError(error); }
}

