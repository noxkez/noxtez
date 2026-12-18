import {test} from "node:test";
import {strict as assert} from "node:assert";
import {publicDatabaseRead,logDatabaseIssue} from "../src/server/public-db";

test("public database read returns available data and bounds outage with cooldown",async()=>{
  const success=publicDatabaseRead("success-fixture",async()=>["configured"],()=>["fallback"]);
  assert.deepEqual(await success(),["configured"]);
  let calls=0;
  const pending=publicDatabaseRead("timeout-fixture",async()=>{
    calls++;
    return new Promise<string>(()=>{});
  },()=>"published catalog",10,15_000);
  assert.equal(await pending(),"published catalog");
  assert.equal(await pending(),"published catalog");
  assert.equal(calls,1);
});
test("database diagnostics never serialize messages, credentials, or unknown values",t=>{
  const spy=t.mock.method(console,"error",()=>{});
  logDatabaseIssue("database_health_unavailable",{name:"PostgresError",code:"28P01",message:"postgres://user:private@example.test"});
  logDatabaseIssue("database_health_unavailable",{name:"private-user",code:"postgres://secret"});
  assert.deepEqual(spy.mock.calls.map(call=>call.arguments),[
    ["database_health_unavailable",{name:"PostgresError",code:"28P01"}],
    ["database_health_unavailable",{name:"unknown",code:"unknown"}],
  ]);
});
