import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {test} from "node:test";
import {PGlite} from "@electric-sql/pglite";
import {pgliteAdapter,type Database} from "../src/server/db";
import {readPublicHomeBoard} from "../src/server/sponsors";

test("the public home board reads configured capacity and current slot winners in one query",async()=>{
  const local=new PGlite();
  try {
    for(const file of ["0001_platform.sql","0002_inquiries.sql","0004_sponsor_slots.sql"])
      await local.exec(await readFile("supabase/migrations/"+file,"utf8"));
    const delegate=pgliteAdapter(local);
    let queries=0;
    const db:Database={...delegate,query:<T extends Record<string,unknown>>(sql:string,params?:Parameters<Database["query"]>[1])=>{
      queries++;
      return delegate.query<T>(sql,params);
    }};
    const board=async()=>{
      const before=queries;
      const result=await readPublicHomeBoard(db);
      assert.equal(queries-before,1);
      return result;
    };
    await delegate.query("DELETE FROM noxtez.settings WHERE key='home-slots'");
    assert.deepEqual(await board(),{capacity:5,ads:[]});
    await delegate.query("INSERT INTO noxtez.settings(key,value) VALUES('home-slots','3')");
    const id=(n:number)=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
    const logo="data:image/png;base64,local-fixture";
    const anchor=new Date().toISOString();
    const insert=(n:number,slot:number|null,placement:string,active:boolean,from:number,until:number)=>delegate.query(
      "INSERT INTO noxtez.sponsors(id,slot,placement,active,starts_at,ends_at,name,description,logo,destination) VALUES($1,$2,$3,$4,$9::timestamptz+$5::int*interval '1 hour',$9::timestamptz+$6::int*interval '1 hour',$7,'Details',$8,'https://example.com')",
      [id(n),slot,placement,active,from,until,"Sponsor "+n,logo,anchor]);
    await insert(5,1,"home",true,-5,1); // older matching campaign
    await insert(2,1,"home",true,-2,1);
    await insert(3,1,"home",true,-2,1); // an exact start tie follows ID ordering
    await insert(7,3,"home",true,-1,1);
    await insert(8,2,"home",true,1,2);
    await insert(9,2,"home",true,-4,-1);
    await insert(10,2,"home",false,-1,1);
    await insert(11,2,"tool",true,-1,1);
    await insert(12,4,"home",true,-1,1);
    await insert(13,null,"home",true,-1,1);
    assert.deepEqual(await board(),{capacity:3,ads:[2,7].map((n)=>({
      id:id(n),slot:n===2?1:3,placement:"home",name:"Sponsor "+n,description:"Details",logo,
    }))});
    await delegate.query("UPDATE noxtez.settings SET value='0' WHERE key='home-slots'");
    assert.deepEqual(await board(),{capacity:0,ads:[]});
    await delegate.query("UPDATE noxtez.settings SET value='\"2\"' WHERE key='home-slots'");
    assert.equal((await board()).capacity,2);
  } finally { await local.close(); }
});
