import { databaseAdapterLabel,databaseConfigured,getDb } from "@/server/db";
import { databaseDeadline,logDatabaseIssue } from "@/server/public-db";
import { response } from "@/server/http";
export const dynamic = "force-dynamic";
export async function GET() {
  if (!databaseConfigured()) return response({status:"ok",database:"disabled"});
  console.info("database_health_probe_started",{adapter:databaseAdapterLabel()});
  let stage:"adapter"|"query"="adapter";
  try {
    await databaseDeadline(async()=>{
      const db=await getDb();
      stage="query";
      await db.query("SELECT 1 FROM noxtez.rooms LIMIT 1");
    },6_000);
    return response({status:"ok",database:"ready"});
  }
  catch (error) { logDatabaseIssue("database_health_unavailable",error,stage);return response({status:"degraded",database:"unavailable"},503); }
}

