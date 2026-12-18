import assert from "node:assert/strict";
import {test} from "node:test";
import {runTool} from "../src/engine/run";

const run=(id:string,date:string,value?:string)=>runTool({
  id:"date-"+id,text:"",files:[],values:{p0:date,...(value===undefined?{}:{p1:value})},
});

test("calendar date operations use civil days and valid ordinal and ISO week positions across time zones",async()=>{
  const previous=process.env.TZ;
  try{
    for(const [zone,httpDate] of [
      ["UTC","Sun, 09 Mar 2025 00:00:00 GMT"],
      ["Asia/Kolkata","Sat, 08 Mar 2025 18:30:00 GMT"],
      ["America/New_York","Sun, 09 Mar 2025 05:00:00 GMT"],
    ]){
      process.env.TZ=zone;
      for(const [id,input,parameter,output] of [
        ["setdayofyear","2024-08-01","60","2024-02-29"],
        ["setdayofyear","2024-08-01","366","2024-12-31"],
        ["setisoweek","2020-01-02","53","2020-12-31"],
        // This civil date belongs to ISO week year 2020, so week 53 is valid.
        ["setisoweek","2021-01-01","53","2021-01-01"],
        ["adddays","2025-03-08","2","2025-03-10"],
        ["adddays","2025-03-10","-1","2025-03-09"],
        ["adddays","2025-06-01","0","2025-06-01"],
        ["addbusinessdays","2025-03-10","-1","2025-03-07"],
        ["addmonths","2024-03-31","-1","2024-02-29"],
        ["nextday","2025-06-01","6","2025-06-07"],
        ["previousday","2025-06-07","0","2025-06-01"],
      ])assert.equal((await run(id,input,parameter)).text,output,zone+" "+id);
      assert.equal((await run("formatrfc7231","2025-03-09")).text,httpDate,zone);
      for(const [id,input,parameter,error] of [
        ["setdayofyear","2025-06-01","366",/1 to 365/],
        ["setdayofyear","2024-06-01","0",/1 to 366/],
        ["setisoweek","2025-06-01","53",/1 to 52 for ISO week year 2025/],
        ["setisoweek","2020-06-01","0",/1 to 53 for ISO week year 2020/],
        ["nextday","2025-06-01","7",/weekday/],
        ["previousday","2025-06-01","-1",/weekday/],
        ["nextday","2025-06-01","2.5",/weekday/],
      ] as const)await assert.rejects(run(id,input,parameter),error,zone+" "+id);
      for(const id of ["adddays","addbusinessdays","addmonths","addisoweekyears"])
        await assert.rejects(run(id,"2025-06-01","-1.5"),/whole number/,zone+" "+id);
      await assert.rejects(run("adddays","2025-02-29","1"),/valid date/,zone);
    }
  }finally{
    if(previous===undefined)delete process.env.TZ;else process.env.TZ=previous;
  }
});
