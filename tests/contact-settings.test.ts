import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import {DEFAULT_PUBLIC_CONTACT_EMAIL,contactEmailHref,inspectPublicContactUrl,normalizePublicContactEmail,sanitizePublicContactLinks} from "../src/lib/contact-destinations";
import {publicContactDefaults,readContactSettings} from "../src/server/contact-settings";
import {migrationPath,pgliteAdapter} from "../src/server/db";
import {ownerAction} from "../src/server/owner";

test("public contact labels come from safe domains and links cannot carry credentials",()=>{
  assert.equal(normalizePublicContactEmail("Business+ads@Example.ORG"),"Business+ads@example.org");
  for(const invalid of ["owner@example.org?bcc=someone@example.org","owner@example.org\r\n","first..last@example.org",".name@example.org","name@localhost"])
    assert.equal(normalizePublicContactEmail(invalid),null,invalid);
  assert.match(contactEmailHref("Business+ads@example.org",2),/^mailto:Business%2Bads@example\.org\?subject=.*slot%2002$/);
  for(const invalid of ["javascript:alert(1)","//example.org","http://example.org","https://user:password@example.org",
    "https://@example.org","https://example.org:8443","https://example.org\\@github.com",
    "https://127.0.0.1","https://localhost","https://example.org?access_token=secret","https://example.org#refresh_token=secret",
    "https://github.com/noxkez","https://gist.GITHUB.com./owner","https://owner.github.io","https://git.io/abc","https://linkedin.com/"])
    assert.equal(inspectPublicContactUrl(invalid),null,invalid);
  assert.equal(inspectPublicContactUrl("https://linkedin.com.example.org/path")?.provider,"other");
  assert.deepEqual(sanitizePublicContactLinks(["https://www.example.org","https://in.linkedin.com/in/example","https://www.example.org/"]),[
    {url:"https://in.linkedin.com/in/example",provider:"linkedin",label:"LinkedIn"},
    {url:"https://www.example.org/",provider:"other",label:"example.org"},
  ]);
  assert.deepEqual(publicContactDefaults({CONTACT_EMAIL:"account@example.org",CONTACT_LINKEDIN_URL:"https://linkedin.com/in/old",CONTACT_GITHUB_URL:"https://github.com/example"}),{
    email:DEFAULT_PUBLIC_CONTACT_EMAIL,links:[],
  });
});

test("owner contact action persists, blocks invalid URLs atomically, and removes all links",async()=>{
  const engine=new PGlite();
  try{
    await engine.exec(await readFile(migrationPath(),"utf8"));
    const db=pgliteAdapter(engine);
    await db.query("SET ROLE noxtez_app");
    await ownerAction(db,{action:"public-contact",email:"Press+ads@example.org",urls:["https://www.example.org","https://www.linkedin.com/company/example"]});
    assert.deepEqual(await readContactSettings(db),{
      email:"Press+ads@example.org",links:[
        {url:"https://www.linkedin.com/company/example",label:"LinkedIn",provider:"linkedin"},
        {url:"https://www.example.org/",label:"example.org",provider:"other"},
      ],
    });
    await assert.rejects(ownerAction(db,{action:"public-contact",email:"edited@example.org",urls:["https://github.com/account"]}),/GitHub links/);
    await assert.rejects(ownerAction(db,{action:"public-contact",email:"edited@example.org",urls:["https://example.org","https://example.org/"]}),/duplicate/);
    assert.equal((await readContactSettings(db)).email,"Press+ads@example.org");
    assert.deepEqual(await db.query("SELECT action,subject FROM noxtez.audit WHERE action='public-contact'"),[{action:"public-contact",subject:"public-contact"}]);
    await ownerAction(db,{action:"public-contact",email:DEFAULT_PUBLIC_CONTACT_EMAIL,urls:[]});
    assert.deepEqual(await readContactSettings(db),{email:DEFAULT_PUBLIC_CONTACT_EMAIL,links:[]});
  }finally{await engine.close();}
});
