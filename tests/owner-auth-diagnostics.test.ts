import assert from "node:assert/strict";
import test from "node:test";
import { ownerAuth, ownerAuthConfig } from "../src/server/owner-supabase";

const config=ownerAuthConfig({
  SUPABASE_URL:"https://fixtureproject.supabase.co",
  SUPABASE_PUBLISHABLE_KEY:"sb_publishable_fixture-key",
  OWNER_SUPABASE_USER_ID:"12345678-1234-1234-1234-123456789abc",
  OWNER_PASSWORD_ONLY:"1",
})!;
const creds={email:"synthetic-owner@example.invalid",password:"test-fixture-password"};
const unavailable="Owner authentication is temporarily unavailable.";
const sensitive=[config.origin,config.key,creds.email,creds.password,"raw-secret-error","raw-upstream-body"];

test("Auth diagnostics normalize failure operations without exposing inputs",async(t)=>{
  const warning=t.mock.method(console,"warn",()=>{});
  const cases=[
    {request:async()=>{throw new Error("raw-secret-error");},cause:"transport"},
    {request:async()=>new Response("raw-upstream-body",{status:502}),cause:"upstream_5xx",status:502},
    {request:async()=>new Response("raw-upstream-body",{status:200}),cause:"invalid_json",status:200},
  ];
  for(const [i,c] of cases.entries()){
    await assert.rejects(ownerAuth(config,c.request).verify(creds),{message:unavailable,status:503});
    const [event,detail]=warning.mock.calls[i].arguments;
    assert.equal(event,"owner_auth_upstream_failed");
    assert.equal(detail.operation,"password_token");
    assert.equal(detail.cause,c.cause);
    assert.equal(detail.status,c.status);
    assert.ok(Number.isInteger(detail.duration_ms)&&detail.duration_ms>=0);
    assert.ok(sensitive.every(secret=>!JSON.stringify([event,detail]).includes(secret)));
  }
  await assert.rejects(ownerAuth(config,async()=>new Response("raw-upstream-body",{status:400})).verify(creds),
    {message:"Email, password or authenticator code is invalid."});
  assert.equal(warning.mock.calls.length,cases.length);
});

test("Auth diagnostics distinguish own request timeout and setup failure",async(t)=>{
  const warning=t.mock.method(console,"warn",()=>{});
  const timeout=t.mock.method(AbortSignal,"timeout",()=>AbortSignal.abort());
  await assert.rejects(ownerAuth(config,async(_url,init)=>{
    assert.equal(init?.signal?.aborted,true);
    throw new Error("raw-secret-error");
  }).verify(creds),{message:unavailable,status:503});
  assert.equal(warning.mock.calls[0].arguments[1].cause,"request_timeout");
  timeout.mock.mockImplementation(()=>{throw new Error("raw-secret-error");});
  await assert.rejects(ownerAuth(config,async()=>{assert.fail("should not call upstream");}).verify(creds),{message:unavailable,status:503});
  assert.equal(warning.mock.calls[1].arguments[1].cause,"request_setup");
  assert.ok(!JSON.stringify(warning.mock.calls.map(c=>c.arguments)).includes("raw-secret-error"));
});

test("Auth refuses redirects without forwarding owner credentials or logging Location",async(t)=>{
  const warning=t.mock.method(console,"warn",()=>{});
  const location="https://redirect.example.invalid/private-value";
  let calls=0;
  const request:typeof fetch=async(input,init)=>{
    calls++;
    assert.ok(String(input).startsWith(config.origin+"/auth/v1/"));
    assert.equal(init?.redirect,"manual");
    return new Response(null,{status:302,headers:{Location:location}});
  };
  await assert.rejects(ownerAuth(config,request).verify(creds),{message:unavailable,status:503});
  assert.equal(calls,1);
  const [event,detail]=warning.mock.calls[0].arguments;
  assert.equal(event,"owner_auth_upstream_failed");
  assert.equal(detail.operation,"password_token");
  assert.equal(detail.cause,"redirect");
  assert.equal(detail.status,302);
  assert.ok(!JSON.stringify([event,detail]).includes(location));
});
