import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { highlights,tools } from "../src/lib/catalog";
import { migrationPath,pgliteAdapter,type Database } from "../src/server/db";
import { applyCatalogRules,readCatalogRules,readPublicMetadataRules } from "../src/server/public-metadata";

test("one public SQL read replaces three and preserves fresh catalog/category/Tez rules",async()=>{
  const engine=new PGlite();
  try{
    await engine.exec(await readFile(migrationPath(),"utf8"));
    const db=pgliteAdapter(engine);
    const disabled=highlights.find(id=>tools.some(tool=>tool.id===id&&tool.category!=="pdf"));
    const featured=tools.find(tool=>tool.category!=="pdf"&&tool.id!==disabled&&!highlights.includes(tool.id));
    assert.ok(disabled&&featured);
    const settings={enabled:false,general:true,provider:"example",model:"synthetic",prompts:["Example"],dailyRequests:123,apiKey:"synthetic-not-for-public"};
    await db.query("INSERT INTO noxtez.tool_settings(slug,enabled,featured) VALUES($1,false,false),($2,true,true) ON CONFLICT(slug) DO UPDATE SET enabled=excluded.enabled,featured=excluded.featured",[disabled,featured.id]);
    await db.query("INSERT INTO noxtez.category_settings(slug,enabled) VALUES('pdf',false) ON CONFLICT(slug) DO UPDATE SET enabled=excluded.enabled");
    await db.query("INSERT INTO noxtez.settings(key,value) VALUES('tez',$1::jsonb) ON CONFLICT(key) DO UPDATE SET value=excluded.value",[JSON.stringify(settings)]);
    let calls=0;
    const counted:Database={
      ...db,
      query:(sql,params)=>{calls++;return db.query(sql,params);},
    };

    const [oldTools,oldCategories,oldTez] = await Promise.all([
      counted.query<{slug:string;enabled:boolean;featured:boolean|null}>("SELECT slug,enabled,featured FROM noxtez.tool_settings"),
      counted.query<{slug:string;enabled:boolean}>("SELECT slug,enabled FROM noxtez.category_settings"),
      counted.query<{value:typeof settings}>("SELECT value FROM noxtez.settings WHERE key='tez'"),
    ]);
    assert.equal(calls,3);

    calls=0;
    const snapshot=await readPublicMetadataRules(counted);
    assert.equal(calls,1);
    const catalog=applyCatalogRules(snapshot);
    const prior=applyCatalogRules({tool_rules:oldTools,category_rules:oldCategories});
    assert.deepEqual(catalog,prior);
    assert.ok(!catalog.list.some(tool=>tool.id===disabled||tool.category==="pdf"));
    assert.ok(catalog.featured.includes(featured.id));
    assert.ok(!catalog.featured.includes(disabled));
    const {enabled,general,provider,model,prompts}=oldTez[0].value;
    assert.deepEqual(snapshot.tez_rules,{enabled,general,provider,model,prompts});
    assert.ok(!JSON.stringify(snapshot).includes("synthetic-not-for-public"));

    calls=0;
    assert.deepEqual(applyCatalogRules(await readCatalogRules(counted)),catalog);
    assert.equal(calls,1);

    await db.query("UPDATE noxtez.settings SET value='{}'::jsonb WHERE key='tez'");
    await db.query("UPDATE noxtez.category_settings SET enabled=true WHERE slug='pdf'");
    const next=await readPublicMetadataRules(counted);
    assert.deepEqual(next.tez_rules,{});
    assert.ok(applyCatalogRules(next).list.some(tool=>tool.category==="pdf"));
    assert.ok(!applyCatalogRules(next).list.some(tool=>tool.id===disabled));
    await db.query("DELETE FROM noxtez.settings WHERE key='tez'");
    assert.equal((await readPublicMetadataRules(counted)).tez_rules,null);
  }finally{await engine.close();}
});
