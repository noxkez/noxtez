import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {test} from "node:test";
import {PGlite} from "@electric-sql/pglite";
import {pgliteAdapter} from "../src/server/db";
import {ownerAction} from "../src/server/owner";
import {localSponsorTime,SPONSOR_DAY_MS,toSponsorUtc} from "../src/lib/sponsor-publication";

test("scheduled dates round-trip from browser local time, and invalid local dates are rejected",()=>{
  const old=process.env.TZ;
  try{
    process.env.TZ="Asia/Kolkata";
    assert.equal(toSponsorUtc("2027-04-09T12:30"),"2027-04-09T07:00:00.000Z");
    assert.equal(localSponsorTime("2027-04-09T07:00:00.001Z"),"2027-04-09T12:30");
    process.env.TZ="America/New_York";
    assert.throws(()=>toSponsorUtc("2027-03-14T02:30"),/valid local/);
    assert.throws(()=>toSponsorUtc("2027-02-30T07:00"),/valid local/);
  }finally{
    if(old===undefined)delete process.env.TZ;
    else process.env.TZ=old;
  }
});

test("campaigns publish on the database clock, preserve edits, and never overlap the same live slot",async()=>{
  const pg=new PGlite();
  try{
    for(const name of ["0001_platform.sql","0002_inquiries.sql","0003_username.sql","0004_sponsor_slots.sql"])
      await pg.exec(await readFile("supabase/migrations/"+name,"utf8"));
    const db=pgliteAdapter(pg);
    const base={action:"sponsor",placement:"home",slot:1,name:"Local Sponsor",description:"Test",logo:"",destination:"https://example.test/"};
    const read=async(name:string)=>(await db.query<{id:string;active:boolean;start_ms:number;end_ms:number;visible:boolean}>(
      "SELECT id,active,extract(epoch from starts_at)::float8*1000 AS start_ms,extract(epoch from ends_at)::float8*1000 AS end_ms,(active AND starts_at<=now() AND ends_at>now()) AS visible FROM noxtez.sponsors WHERE name=$1",[name]))[0];
    await ownerAction(db,{...base,publication:"now",duration_days:7});
    const published=await read(base.name);
    assert.equal(published.visible,true);
    assert.equal(Math.round(published.end_ms-published.start_ms),7*SPONSOR_DAY_MS);
    assert(Math.abs(Date.now()-published.start_ms)<15_000);
    await assert.rejects(ownerAction(db,{...base,name:"Overlap",publication:"now",duration_days:1}),/already booked/);
    await assert.rejects(ownerAction(db,{...base,name:"Invalid duration",slot:2,publication:"now",duration_days:"3"}),/duration/);
    await assert.rejects(ownerAction(db,{...base,name:"Invalid capacity",slot:6,publication:"now",duration_days:7}),/available homepage slot/);
    await ownerAction(db,{...base,id:published.id,publication:"keep",description:"Edited"});
    assert.deepEqual(await read(base.name),published);
    await ownerAction(db,{...base,id:published.id,publication:"paused"});
    assert.deepEqual(await read(base.name),{...published,active:false,visible:false});
    await ownerAction(db,{...base,name:"New Draft",publication:"paused"});
    assert.equal((await read("New Draft")).visible,false);
    const start=new Date(Date.now()+SPONSOR_DAY_MS).toISOString();
    const end=new Date(Date.now()+2*SPONSOR_DAY_MS).toISOString();
    await ownerAction(db,{...base,name:"Future",publication:"schedule",starts_at:start,ends_at:end});
    assert.equal((await read("Future")).visible,false);
    assert.equal(Math.round((await read("Future")).start_ms),Date.parse(start));
    await assert.rejects(ownerAction(db,{...base,name:"Overlap future",publication:"now",duration_days:3}),/already booked/);
  }finally{await pg.close();}
});
