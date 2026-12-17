import { readdir,readFile } from "node:fs/promises";
import postgres from "postgres";

const url = process.env.MIGRATION_DATABASE_URL;
if (!url) throw new Error("Set MIGRATION_DATABASE_URL to your database migration role.");
const sql = postgres(url,{ max:1,onnotice:()=>{} });
const path = new URL("../supabase/migrations/",import.meta.url);
try {
  await sql.begin(async transaction => {
    await transaction.unsafe("SELECT pg_advisory_xact_lock(117886020)");
    await transaction.unsafe("CREATE SCHEMA IF NOT EXISTS noxtez_admin; REVOKE ALL ON SCHEMA noxtez_admin FROM PUBLIC; CREATE TABLE IF NOT EXISTS noxtez_admin.migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());");
    for (const file of (await readdir(path)).filter(name => name.endsWith(".sql")).sort()) {
      if ((await transaction.unsafe("SELECT 1 FROM noxtez_admin.migrations WHERE name=$1",[file])).length) continue;
      await transaction.unsafe(await readFile(new URL(file,path),"utf8"));
      await transaction.unsafe("INSERT INTO noxtez_admin.migrations(name) VALUES ($1)",[file]);
      console.log("Applied", file);
    }
  });
} finally { await sql.end(); }

