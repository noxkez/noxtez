import { editProfile } from "../src/server/community";
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { pgliteAdapter,migrationPath } from "../src/server/db";
import { communityAction,createProfile,deleteProfile,messages,publicProfile,rooms } from "../src/server/community";
import { body,rateLimit,requireOrigin } from "../src/server/http";
import { insertSession,totpAt,verifyOwner } from "../src/server/auth";
import { ownerAction } from "../src/server/owner";
import { recordSponsor,secureDestination } from "../src/server/sponsors";
import { readTurns,streamProvider } from "../src/server/tez-provider";

test("real PostgreSQL schema enforces backend isolation, identity, moderation and sponsor rules",async () => {
  const engine = new PGlite();
  const db = pgliteAdapter(engine);
  try {
    const migration = await readFile(migrationPath(),"utf8")+"\n"+await readFile("supabase/migrations/0002_inquiries.sql","utf8")+"\n"+await readFile("supabase/migrations/0003_username.sql","utf8")+"\n"+await readFile("supabase/migrations/0004_sponsor_slots.sql","utf8");
    await engine.exec(migration);
    await engine.exec(migration);
    assert.equal((await rooms(db)).length,5);
    await engine.exec("CREATE ROLE unprivileged NOLOGIN; GRANT USAGE ON SCHEMA noxtez TO unprivileged; GRANT SELECT ON noxtez.profiles TO unprivileged;");
    await db.query("SET ROLE noxtez_app");
    const alice = await createProfile(db,randomUUID(),{username:"ALICE",display_name:"Alice"});
    const bob = await createProfile(db,randomUUID(),{username:"bob",display_name:"Bob"});
    assert.equal(alice.username,"alice");
    await assert.rejects(createProfile(db,randomUUID(),{username:"aLiCe"}),/already taken/);
    await assert.rejects(createProfile(db,randomUUID(),{username:"kelvin_K"}),/starting with a letter/);
    await assert.rejects(createProfile(db,randomUUID(),{username:"portrait_case",avatar:"data:image/jpeg;base64,AAAA"}),/stay in your browser/);
    const claimed = await Promise.allSettled([createProfile(db,randomUUID(),{username:"Race_Name"}),createProfile(db,randomUUID(),{username:"race_name"})]);
    assert.equal(claimed.filter(item=>item.status==="fulfilled").length,1);
    assert.equal(claimed.filter(item=>item.status==="rejected" && /already taken/.test(String(item.reason))).length,1);
    await assert.rejects(createProfile(db,randomUUID(),{username:"admin"}),/nonreserved/);
    const visitor=await createProfile(db,randomUUID(),{username:"visitor",display_name:"Visitor",bio:"A test."});
    assert.equal(visitor.bio,"A test.");
    await assert.rejects(editProfile(db,visitor,{...visitor,username:"ALICE"}),/already taken/);
    const renamed=await editProfile(db,visitor,{...visitor,username:"visitor2"});
    assert.equal(renamed.username,"visitor2");
    await assert.rejects(editProfile(db,renamed,{...renamed,username:"visitor3"}),/seven days/);
    await db.query("DELETE FROM noxtez.profiles WHERE id=$1",[visitor.id]);
    await insertSession(db,"opaque-synthetic-token",alice.id,false);
    assert.notEqual((await db.query("SELECT token_hash FROM noxtez.sessions"))[0].token_hash,"opaque-synthetic-token");
    await db.query("RESET ROLE");
    await db.query("SET ROLE unprivileged");
    assert.equal((await db.query("SELECT * FROM noxtez.profiles")).length,0);
    await assert.rejects(db.query("SELECT token_hash FROM noxtez.sessions"),/permission denied/);
    await db.query("RESET ROLE");
    await db.query("SET ROLE noxtez_app");
    await db.query("UPDATE noxtez.profiles SET avatar=$1 WHERE id=$2",["data:image/jpeg;base64,LEGACYBYTES",alice.id]);
    assert.equal((await publicProfile(db,"alice")).avatar,"violet");
    const posted = await communityAction(db,alice,{ action:"send",room:"general",text:"Hello <img src=x onerror=alert(1)>" }) as {id:string};
    await assert.rejects(communityAction(db,bob,{action:"send",room:"design",text:"Cross room",reply:posted.id}),/unavailable/);
    await assert.rejects(communityAction(db,bob,{action:"send",room:"private",text:"No access"}),/unavailable/);
    await communityAction(db,bob,{action:"react",room:"general",message:posted.id,emoji:"👍"});
    assert.equal((await messages(db,"general",bob.id,null,"img")).messages[0].reactions[0].mine,true);
    assert.equal((await messages(db,"general",bob.id,null,"img")).messages[0].avatar,"violet");
    await communityAction(db,bob,{action:"report",room:"general",message:posted.id,reason:"Suspicious message"});
    await assert.rejects(communityAction(db,bob,{action:"report",room:"general",message:posted.id,reason:"Duplicate"}),/already reported/);
    await communityAction(db,bob,{action:"block",room:"general",message:posted.id});
    assert.equal((await messages(db,"general",bob.id,null,"")).messages.length,0);
    await communityAction(db,bob,{action:"unblock",room:"general",user:alice.id});
    assert.equal((await messages(db,"general",bob.id,null,"")).messages.length,1);
    const [report] = await db.query<{id:string}>("SELECT id::text FROM noxtez.reports");
    await ownerAction(db,{action:"review-report",id:report.id,resolution:"hide"});
    assert.equal((await messages(db,"general",null,null,"")).messages.length,0);
    await assert.rejects(ownerAction(db,{action:"tool",slug:"fake-tool",enabled:true,featured:true}),/verified registry/);
    await ownerAction(db,{action:"sponsor",placement:"home",name:"Test sponsor",description:"Fixture",destination:"https://example.com/campaign",active:true,starts_at:"2020-01-01T00:00:00Z",ends_at:"2099-01-01T00:00:00Z"});
    const second={action:"sponsor",placement:"home",slot:2,name:"Campaign B",description:"Second slot",destination:"https://example.com/b",active:true,starts_at:"2024-01-01T00:00:00Z",ends_at:"2099-01-01T00:00:00Z"};
    await assert.rejects(ownerAction(db,{...second,slot:1}),/already booked/);
    await ownerAction(db,second);
    await assert.rejects(ownerAction(db,{action:"home-slots",count:1}),/pause campaigns/);
    await ownerAction(db,{action:"home-slots",count:2});
    await assert.rejects(ownerAction(db,{...second,slot:3}),/available homepage slot/);
    const [sponsor] = await db.query<{id:string}>("SELECT id FROM noxtez.sponsors WHERE slot=1");
    assert.equal((await recordSponsor(db,sponsor.id,"click")).destination,"https://example.com/campaign");
    await recordSponsor(db,sponsor.id,"impression");
    assert.deepEqual(await db.query("SELECT impressions::int,clicks::int FROM noxtez.sponsor_metrics"),[{impressions:1,clicks:1}]);
    await rateLimit(db,"test","test",2,60);await rateLimit(db,"test","test",2,60);
    await assert.rejects(rateLimit(db,"test","test",2,60),/Too many/);
    await deleteProfile(db,alice);
    assert.equal((await db.query("SELECT * FROM noxtez.sessions")).length,0);
    assert.equal((await db.query("SELECT * FROM noxtez.messages")).length,0);
  } finally { await engine.close(); }
});

test("owner authenticator accepts a valid one-time code once",async () => {
  const engine = new PGlite();
  const oldSecret = process.env.OWNER_TOTP_SECRET,oldKey = process.env.OWNER_ACCESS_KEY;
  process.env.OWNER_TOTP_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
  process.env.OWNER_ACCESS_KEY = "synthetic-owner-key-at-least-thirty-two-characters";
  try {
    await engine.exec(await readFile(migrationPath(),"utf8"));
    const db = pgliteAdapter(engine), now = 59_000,code = totpAt(process.env.OWNER_TOTP_SECRET,1);
    assert.equal(code,"287082");
    assert.equal(await verifyOwner(db,"wrong",code,now),false);
    assert.equal(await verifyOwner(db,process.env.OWNER_ACCESS_KEY,code,now),true);
    assert.equal(await verifyOwner(db,process.env.OWNER_ACCESS_KEY,code,now),false);
  } finally {
    if (oldSecret === undefined) delete process.env.OWNER_TOTP_SECRET; else process.env.OWNER_TOTP_SECRET = oldSecret;
    if (oldKey === undefined) delete process.env.OWNER_ACCESS_KEY; else process.env.OWNER_ACCESS_KEY = oldKey;
    await engine.close();
  }
});

test("HTTP boundaries reject cross-origin requests, excessive bodies and unsafe sponsor links",async () => {
  const request = new Request("http://localhost/api/tez",{method:"POST",headers:{origin:"https://other.example","content-type":"application/json"},body:'{"x":true}'});
  assert.throws(() => requireOrigin(request),/origin/);
  await assert.rejects(body(request,4),/large/);
  assert.throws(() => secureDestination("javascript:alert(1)"),/HTTPS/);
  assert.throws(() => secureDestination("https://user@example.com"),/HTTPS/);
  assert.throws(() => readTurns([{role:"system",content:"inject"}]),/Each message/);
});

test("Tez adapter streams split frames, isolates credentials and propagates cancellation",async () => {
  const controller = new AbortController(), chunks:string[] = [];
  let usage = {input:0,output:0};
  const fake:typeof fetch = async (url,options) => {
    assert.equal(url,"https://model.example/v1/chat/completions");
    assert.equal(new Headers(options?.headers).get("Authorization"),"Bearer synthetic-test-key");
    assert.equal(options?.signal,controller.signal);
    assert.equal(JSON.parse(String(options?.body)).stream,true);
    const enc = new TextEncoder();
    return new Response(new ReadableStream({start(stream) {
      stream.enqueue(enc.encode('data: {"choices":[{"del'));
      stream.enqueue(enc.encode('ta":{"content":"Hello"}}]}\n\ndata: {"usage":{"prompt_tokens":7,"completion_tokens":2}}\n\ndata: [DONE]\n\n'));
      stream.close();
    }}),{headers:{"content-type":"text/event-stream"}});
  };
  const provider = {endpoint:"https://model.example/v1/chat/completions",apiKey:"synthetic-test-key",model:"mock-only"};
  await streamProvider(provider,[{role:"user",content:"Hello"}],{onText:value => chunks.push(value),onUsage:value => {usage=value;}},controller.signal,fake);
  assert.deepEqual(chunks,["Hello"]);assert.deepEqual(usage,{input:7,output:2});
  const awaiting:typeof fetch = async (_url,options) => new Promise((_resolve,reject) =>
    options?.signal?.addEventListener("abort",() => reject(options.signal?.reason),{ once:true }));
  const promise = streamProvider(provider,[{role:"user",content:"Wait"}],{onText:()=>{},onUsage:()=>{}},controller.signal,awaiting);
  controller.abort();
  await assert.rejects(promise,/abort/i);
  const error:typeof fetch = async () => new Response("credentials missing",{status:401});
  await assert.rejects(streamProvider(provider,[{role:"user",content:"Wait"}],{onText:()=>{},onUsage:()=>{}},new AbortController().signal,error),/returned an error/);
});

