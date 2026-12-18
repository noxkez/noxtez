import {test} from "node:test";
import {strict as assert} from "node:assert";
import type postgres from "postgres";
import {transientPostgresAdapter} from "../src/server/db";
import {databaseDeadline,logDatabaseIssue} from "../src/server/public-db";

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
