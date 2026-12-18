import { databaseConfigured,getDb } from "@/server/db";
import { logDatabaseIssue } from "@/server/public-db";
import { response } from "@/server/http";
export const dynamic = "force-dynamic";
export async function GET() {
  if (!databaseConfigured()) return response({status:"ok",database:"disabled"});
  try { await (await getDb()).query("SELECT 1 FROM noxtez.rooms LIMIT 1");return response({status:"ok",database:"ready"}); }
  catch (error) { logDatabaseIssue("database_health_unavailable",error);return response({status:"degraded",database:"unavailable"},503); }
}

