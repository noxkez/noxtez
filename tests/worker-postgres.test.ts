import {test} from "node:test";
import {strict as assert} from "node:assert";
import type postgres from "postgres";
import {databaseAdapterLabel,databaseConfigured,hyperdriveConnectionString,transientPostgresAdapter} from "../src/server/db";
import {databaseDeadline,databaseIssue,logDatabaseIssue} from "../src/server/public-db";

test("Worker Postgres queries are bounded and each client closes after its own operation",async()=>{
  let opened=0,closed=0,active=0,high=0;
  const db=transientPostgresAdapter(()=>{
    const id=++opened;active++;high=Math.max(high,active);
    return {
      unsafe:async(query:string)=>{
        await new Promise(resolve=>setTimeout(resolve,5));
        if(query==="fail")throw new Error("fixture query failure");
        return [{id}];
      },
      end:async()=>{closed++;active--;},
    } as unknown as ReturnType<typeof postgres>;
  },2);
  const results=await Promise.allSettled(["one","fail","three","four"].map(query=>db.query(query)));
  assert.deepEqual(results.map(result=>result.status),["fulfilled","rejected","fulfilled","fulfilled"]);
  assert.equal(opened,4);
  assert.equal(closed,4);
  assert.equal(high,2);
});

test("Worker Postgres transaction uses one client before closing, even on rollback",async()=>{
  const operations:string[]=[];
  const db=transientPostgresAdapter(()=>({
    begin:async(run:(db:unknown)=>Promise<unknown>)=>{
      operations.push("begin");
      try{
        return await run({unsafe:async(sql:string)=>{operations.push(sql);return [{ok:true}];}});
      }catch(error){operations.push("rollback");throw error;}
    },
    end:async()=>{operations.push("end");},
  }) as unknown as ReturnType<typeof postgres>);
  await assert.rejects(db.transaction(async(tx)=>{
    await tx.query("first");
    await tx.transaction(inner=>inner.query("second"));
    throw Error("fixture");
  }),/fixture/);
  assert.deepEqual(operations,["begin","first","second","rollback","end"]);
});

test("health deadline rejects a stalled socket and only safe TLS log codes survive",async t=>{
  await assert.rejects(databaseDeadline(()=>new Promise(()=>{}),10),{name:"TimeoutError",code:"DB_PROBE_TIMEOUT"});
  const spy=t.mock.method(console,"error",()=>{});
  logDatabaseIssue("database_health_unavailable",{name:"Error",code:"TLS_CLOSED",message:"never leak"});
  assert.deepEqual(spy.mock.calls.map(call=>call.arguments),[["database_health_unavailable",{name:"Error",code:"TLS_CLOSED"}]]);
});

test("database classifications distinguish Workers transport, TLS, and known auth/schema codes",()=>{
  for(const [text,code] of [
    ["Cannot perform I/O on behalf of a different request","WORKER_CROSS_REQUEST_IO"],
    ["Reading files not supported on CloudFlare","WORKER_FILE_UNSUPPORTED"],
    ["Unsupported TLS option: rejectUnauthorized","WORKER_TLS_UNSUPPORTED"],
    ["The options.rejectUnauthorized option is not implemented","WORKER_TLS_UNSUPPORTED"],
    ["node:net is not available in this environment","WORKER_SOCKET_UNSUPPORTED"],
    ["net.connect is not implemented","WORKER_SOCKET_UNSUPPORTED"],
    ["proxy request failed, cannot connect to the specified address","WORKER_SOCKET_PROXY"],
    ["TLS Handshake Failed.","TLS_HANDSHAKE_FAILED"],
    ["unable to verify the first certificate","TLS_CERTIFICATE"],
    ["tenant or user not found","DB_POOLER_IDENTITY"],
    ['relation "noxtez.rooms" does not exist',"DB_SCHEMA_MISSING"],
  ])assert.equal(databaseIssue(new Error(text)).code,code);
  assert.deepEqual(databaseIssue(new Error("Wrapper", {cause:Object.assign(new Error("Provider rejected"),{name:"PostgresError",code:"28P01"})})),{name:"PostgresError",code:"28P01"});
  assert.deepEqual(databaseIssue(new AggregateError([new Error("proxy request failed, cannot connect to the specified address")],"Failure")),{name:"Error",code:"WORKER_SOCKET_PROXY"});
});

test("health diagnostics never serialize URLs, passwords, arbitrary codes or input messages",t=>{
  const spy=t.mock.method(console,"error",()=>{});
  const err=Object.assign(new Error("TLS handshake failed for postgres://login:SECRET@private.example/db"),{code:"ABCDE"});
  logDatabaseIssue("database_health_unavailable",err,"query");
  const cyc:Error & {cause?:unknown}=new Error("unclassified PRIVATE VALUE");
  cyc.cause=cyc;
  logDatabaseIssue("database_health_unavailable",cyc,"adapter");
  const calls=spy.mock.calls.map(call=>call.arguments);
  assert.deepEqual(calls,[
    ["database_health_unavailable",{name:"Error",code:"TLS_HANDSHAKE_FAILED",stage:"query"}],
    ["database_health_unavailable",{name:"Error",code:"unknown",stage:"adapter"}],
  ]);
  assert.doesNotMatch(JSON.stringify(calls),/SECRET|private\.example|ABCDE|PRIVATE VALUE|postgres:\/\//);
});

test("reads Hyperdrive from current OpenNext request and preserves non-Worker fallback",()=>{
  const symbol=Symbol.for("__cloudflare-context__");
  const context=globalThis as typeof globalThis & {[symbol]?:{env:{HYPERDRIVE?:{connectionString:unknown}}}};
  const initial=Object.getOwnPropertyDescriptor(context,symbol);
  const url=process.env.DATABASE_URL,local=process.env.NOXTEZ_LOCAL_DB,transient=process.env.NOXTEZ_POSTGRES_TRANSIENT;
  try{
    delete process.env.DATABASE_URL;
    delete process.env.NOXTEZ_LOCAL_DB;
    delete process.env.NOXTEZ_POSTGRES_TRANSIENT;
    assert.equal(databaseConfigured(),false);
    context[symbol]={env:{HYPERDRIVE:{connectionString:"postgresql://fixture.invalid/default"}}};
    assert.equal(databaseConfigured(),true);
    assert.equal(databaseAdapterLabel(),"postgres_hyperdrive");
    assert.equal(hyperdriveConnectionString(),"postgresql://fixture.invalid/default");
    context[symbol]={env:{HYPERDRIVE:{connectionString:undefined}}};
    assert.equal(hyperdriveConnectionString(),undefined);
    assert.equal(databaseConfigured(),false);
    process.env.DATABASE_URL="postgresql://fallback.invalid/default";
    assert.equal(databaseAdapterLabel(),"postgres_pooled");
    assert.equal(databaseConfigured(),true);
    delete process.env.DATABASE_URL;
    process.env.NOXTEZ_LOCAL_DB="1";
    assert.equal(databaseAdapterLabel(),"local");
    assert.equal(databaseConfigured(),true);
  }finally{
    if(initial)Object.defineProperty(context,symbol,initial);
    else delete context[symbol];
    for(const [key,value] of [["DATABASE_URL",url],["NOXTEZ_LOCAL_DB",local],["NOXTEZ_POSTGRES_TRANSIENT",transient]]){
      if(value===undefined)delete process.env[key!];else process.env[key!]=value;
    }
  }
});
