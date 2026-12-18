import { readFile,mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import postgres from "postgres";
import { logDatabaseIssue } from "./public-db";

type Value = string | number | boolean | null;
export type Database = {
  query<T extends Record<string, unknown> = Record<string, unknown>>(query:string,params?:Value[]):Promise<T[]>;
  transaction<T>(operation:(db:Database)=>Promise<T>):Promise<T>;
};
// OpenNext places the request's context behind this symbol in its worker template.
// See packages/cloudflare/src/api/cloudflare-context.ts in OpenNext Cloudflare.
// Read it at call time; never persist the context or a database socket globally.
const cloudflareContextSymbol=Symbol.for("__cloudflare-context__");
type OpenNextBindings={env?:{HYPERDRIVE?:{connectionString?:unknown}}};
export function hyperdriveConnectionString(){
  const ctx=(globalThis as typeof globalThis & {[cloudflareContextSymbol]?:OpenNextBindings})[cloudflareContextSymbol];
  const value=ctx?.env?.HYPERDRIVE?.connectionString;
  return typeof value==="string"&&value.trim()?value:undefined;
}
export const databaseConfigured = () => Boolean(hyperdriveConnectionString() || process.env.DATABASE_URL || process.env.NOXTEZ_LOCAL_DB === "1");
const globalDb = globalThis as typeof globalThis & { noxtezDatabase?:Promise<Database> };
export const migrationPath = () => resolve("supabase/migrations/0001_platform.sql");

export function pgliteAdapter(db:PGlite):Database {
  return {
    query:async <T extends Record<string,unknown>>(query:string,params:Value[] = []) => (await db.query<T>(query,params)).rows,
    transaction: operation => db.transaction(async tx => {
      const adapter:Database = { query:async <T extends Record<string,unknown>>(query:string,params:Value[] = []) => (await tx.query<T>(query,params)).rows, transaction: callback => callback(adapter) };
      return operation(adapter);
    })
  };
}
type PostgresClient=ReturnType<typeof postgres>;
export function runningOnCloudflare(){
  return typeof navigator!=="undefined"&&navigator.userAgent==="Cloudflare-Workers";
}
function postgresAdapter(client:PostgresClient,sql:PostgresClient|postgres.TransactionSql=client):Database {
  const db:Database={
    query:async <T extends Record<string,unknown>>(query:string,params:Value[] = []) => await sql.unsafe(query,params) as unknown as T[],
    transaction:operation=>"begin" in sql
      ? client.begin(async tx=>await operation(postgresAdapter(client,tx))) as Promise<Awaited<ReturnType<typeof operation>>>
      : operation(db),
  };
  return db;
}

// A Worker socket belongs to the request opening it. Keep the queue scoped to
// this adapter, and never publish an open client to another request.
export function transientPostgresAdapter(open:()=>PostgresClient,maxConcurrent=3):Database {
  let active=0;
  const waiting:Array<()=>void>=[];
  async function use<T>(operation:(db:Database)=>Promise<T>):Promise<T>{
    if(active<maxConcurrent)active++;
    else await new Promise<void>(resolve=>waiting.push(resolve));
    let client:PostgresClient|undefined;
    try{
      client=open();
      return await operation(postgresAdapter(client));
    }finally{
      try{if(client)await client.end({timeout:0});}
      catch(error){logDatabaseIssue("database_worker_close_unavailable",error);}
      const next=waiting.shift();
      if(next)next();
      else active--;
    }
  }
  return {query:<T extends Record<string,unknown>>(query:string,params:Value[]=[])=>
    use(db=>db.query<T>(query,params)),transaction:operation=>use(db=>db.transaction(operation))};
}

async function connect():Promise<Database> {
  if (process.env.DATABASE_URL) return postgresAdapter(postgres(process.env.DATABASE_URL,{max:8,prepare:false,idle_timeout:30,connect_timeout:8,onnotice:()=>{}}));
  if (process.env.NOXTEZ_LOCAL_DB !== "1") throw new Error("The database has not been configured.");
  const directory = process.env.NOXTEZ_LOCAL_DB_DIR || resolve(".data/pglite");
  if (directory !== "memory://") await mkdir(directory,{ recursive:true });
  const db = new PGlite(directory);
  await db.exec(await readFile(migrationPath(),"utf8"));
  await db.exec(await readFile(resolve("supabase/migrations/0002_inquiries.sql"),"utf8"));
  await db.exec(await readFile(resolve("supabase/migrations/0003_username.sql"),"utf8"));
  await db.exec(await readFile(resolve("supabase/migrations/0004_sponsor_slots.sql"),"utf8"));
  return pgliteAdapter(db);
}
export function databaseAdapterLabel(){
  if(hyperdriveConnectionString())return "postgres_hyperdrive";
  if(process.env.DATABASE_URL)return runningOnCloudflare()||process.env.NOXTEZ_POSTGRES_TRANSIENT==="1"?"postgres_transient":"postgres_pooled";
  return process.env.NOXTEZ_LOCAL_DB==="1"?"local":"disabled";
}
export function getDb() {
  const hyperdrive=hyperdriveConnectionString();
  if(hyperdrive)
    return Promise.resolve(transientPostgresAdapter(()=>postgres(hyperdrive,{max:1,prepare:true,connect_timeout:4,onnotice:()=>{}})));
  const url=process.env.DATABASE_URL;
  if(url&&(runningOnCloudflare()||process.env.NOXTEZ_POSTGRES_TRANSIENT==="1"))
    return Promise.resolve(transientPostgresAdapter(()=>postgres(url,{max:1,prepare:false,connect_timeout:4,onnotice:()=>{}})));
  if (!globalDb.noxtezDatabase) globalDb.noxtezDatabase = connect().catch(error => { delete globalDb.noxtezDatabase; throw error; });
  return globalDb.noxtezDatabase;
}

