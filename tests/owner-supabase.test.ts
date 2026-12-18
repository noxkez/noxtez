import assert from "node:assert/strict";
import test from "node:test";
import {ownerAuth,ownerAuthConfig} from "../src/server/owner-supabase";
const uid="f947929f-72ae-4bcf-b2bf-98b1d6acc888",wrong="c3b22222-3483-4fd0-96fa-893663cbc123";
const factor="aaa22ebb-54de-43a3-941a-b18dc3f4470f",challenge="decaaa65-028b-42ca-b33b-abd6c2d24588";
const env={SUPABASE_URL:"https://ownerproject.supabase.co",SUPABASE_PUBLISHABLE_KEY:"sb_publishable_fixture",OWNER_SUPABASE_USER_ID:uid};
const creds={email:"owner@example.test",password:"synthetic-password"};
const token=(sub:string,aal:string,exp=Math.floor(Date.now()/1000)+1800)=>"e30."+Buffer.from(JSON.stringify({sub,aal,exp})).toString("base64url")+".fixture";
function fake(options:{passwordUid?:string;verified?:boolean;verifyAal?:string;userUid?:string;afterVerified?:boolean;multiplePending?:boolean}={}){
  const paths:string[]=[];
  const request:typeof fetch=async(input,init)=>{
    const url=new URL(String(input));paths.push(url.pathname);
    assert.equal(url.origin,env.SUPABASE_URL);
    assert.equal(init?.redirect,"manual");assert.equal(init?.cache,"no-store");
    const authorization=new Headers(init?.headers).get("authorization");
    if(url.pathname==="/auth/v1/token")return Response.json({access_token:token(options.passwordUid??uid,"aal1")});
    if(url.pathname==="/auth/v1/user"){
      const elevated=authorization==="Bearer "+token(uid,"aal2") || JSON.parse(Buffer.from(authorization!.split(".")[1],"base64url").toString()).aal==="aal2";
      return Response.json({id:options.userUid??uid,factors:[
        {id:factor,factor_type:"totp",status:(elevated?options.afterVerified??true:options.verified??true)?"verified":"unverified"},
        ...(options.multiplePending&&!elevated?[{id:wrong,factor_type:"totp",status:"unverified"}]:[]),
      ]});
    }
    if(url.pathname.endsWith("/challenge"))return Response.json({id:challenge});
    if(url.pathname.endsWith("/verify")){
      const body=JSON.parse(String(init?.body));
      assert.deepEqual(body,{challenge_id:challenge,code:"123456"});
      return Response.json({access_token:token(uid,options.verifyAal??"aal2")});
    }
    throw new Error("Unexpected fetch "+url.pathname);
  };
  return {request,paths};
}

test("owner config fails closed without UUID, privileged keys, or valid project origin",()=>{
  assert.equal(ownerAuthConfig({...env,OWNER_SUPABASE_USER_ID:""}),null);
  assert.equal(ownerAuthConfig({...env,SUPABASE_PUBLISHABLE_KEY:"sb_secret_test"}),null);
  assert.equal(ownerAuthConfig({...env,SUPABASE_URL:"https://supabase.co.evil.test"}),null);
  assert.equal(ownerAuthConfig({...env,SUPABASE_URL:"http://127.0.0.1:1234",NOXTEZ_LOCAL_DB:"1",SITE_URL:"https://noxtez.com"}),null);
});
test("password plus verified TOTP challenges the selected owner, then verifies authenticated AAL2",async()=>{
  const mock=fake();
  await ownerAuth(ownerAuthConfig(env)!,mock.request).verify(creds,"123456");
  assert.deepEqual(mock.paths,["/auth/v1/token","/auth/v1/user",`/auth/v1/factors/${factor}/challenge`,`/auth/v1/factors/${factor}/verify`,"/auth/v1/user"]);
});
test("a different account, AAL1 after verification, or missing verified factor fails closed",async()=>{
  for(const options of [{passwordUid:wrong},{userUid:wrong},{verifyAal:"aal1"},{afterVerified:false},{verified:false}]){
    await assert.rejects(ownerAuth(ownerAuthConfig(env)!,fake(options).request).verify(creds,"123456"),/invalid|No verified/);
  }
});
test("setup cannot claim a foreign factor or overwrite verified MFA",async()=>{
  const mock=fake({verified:false});
  const config=ownerAuthConfig({...env,OWNER_MFA_ENROLLMENT:"1"})!;
  await assert.rejects(ownerAuth(config,mock.request).verify(creds,"123456",wrong),/No verified/);
  await ownerAuth(config,mock.request).verify(creds,"123456",factor);
  await assert.rejects(ownerAuth(config,fake().request).enroll(creds),/already enrolled/);
  await assert.rejects(ownerAuth(ownerAuthConfig(env)!,mock.request).enroll(creds),/Page not found/);
});

test("refresh can finish exactly one pending TOTP enrollment only while enrollment is enabled",async()=>{
  const enabled=ownerAuthConfig({...env,OWNER_MFA_ENROLLMENT:"1"})!;
  await ownerAuth(enabled,fake({verified:false}).request).verify(creds,"123456");
  await assert.rejects(ownerAuth(enabled,fake({verified:false,multiplePending:true}).request).verify(creds,"123456"),/No verified/);
  await assert.rejects(ownerAuth(ownerAuthConfig(env)!,fake({verified:false}).request).verify(creds,"123456"),/No verified/);
});

test("password-only must be explicitly opted in, still rejects non-owner, and blocks enrollment",async()=>{
  const fakeProvider=fake({verified:false});
  const defaultConfig=ownerAuthConfig({...env,OWNER_PASSWORD_ONLY:"true"})!;
  await assert.rejects(ownerAuth(defaultConfig,fakeProvider.request).verify(creds),/invalid/);
  assert.deepEqual(fakeProvider.paths,[]);
  const opted=ownerAuthConfig({...env,OWNER_PASSWORD_ONLY:"1",OWNER_MFA_ENROLLMENT:"1"})!;
  assert.equal(opted.enrollment,false);
  await ownerAuth(opted,fakeProvider.request).verify(creds);
  assert.deepEqual(fakeProvider.paths,["/auth/v1/token","/auth/v1/user"]);
  await assert.rejects(ownerAuth(opted,fake({passwordUid:wrong}).request).verify(creds),/invalid/);
  await assert.rejects(ownerAuth(opted,fake({userUid:wrong}).request).verify(creds),/invalid/);
  await assert.rejects(ownerAuth(opted,fakeProvider.request).enroll(creds),/Page not found/);
});