import {test} from "node:test";
import assert from "node:assert/strict";
import {runTool} from "../src/engine/run";
import {requireOrigin} from "../src/server/http";

test("every requested measurement family has a known conversion",async()=>{
 const cases:[string,string,string,number][]=[
  ["convert","Feet","Inches",12],["mass","lb","oz",16],["mass","tonne","kg",1000],
  ["area","Guntha","ft^2",1089],["area","Bigha (27225 sq ft)","ft^2",27225],
  ["area","Bigha (14400 sq ft)","ft^2",14400],["volume","gal","l",3.785411784],
  ["temperature","degC","degF",33.8],["speed","knots","km/h",1.852],
  ["pressure","atm","Pa",101325],["energy","cal","J",4.184],["power","hp","W",745.699872],
  ["torque","ft lbf","N m",1.35581794833],["angle","deg","rad",Math.PI/180],
 ];
 for(const [family,from,to,expected] of cases){
  const amount:Record<string,string>=family==="convert"?{value:"1",from,to}:{amount:"1",from,to};
  const output=await runTool({id:"unit-"+family,values:amount as Record<string,string>,text:"",files:[]});
  const actual=parseFloat(output.text!.replaceAll(",",""));
  assert.ok(Math.abs(actual-expected)<1e-6*Math.max(expected,1),family+" "+from+" produced "+actual);
 }
});
test("only matching loopback hosts and ports in local mode can use the owner alias",()=>{
 const oldDB=process.env.NOXTEZ_LOCAL_DB,original=process.env.SITE_URL;
 process.env.NOXTEZ_LOCAL_DB="1";process.env.SITE_URL="http://127.0.0.1:3000";
 const req=(origin:string,host:string,site="same-origin")=>new Request("http://127.0.0.1:3000/api/owner",{headers:{origin,host,"sec-fetch-site":site}});
 try{
  const alias="http://localhost:3000";
  requireOrigin(req(alias,"localhost:3000"));
  assert.throws(()=>requireOrigin(req(alias,"other.org")));
  assert.throws(()=>requireOrigin(req(alias,"localhost:3000","cross-site")));
  assert.throws(()=>requireOrigin(req("http://localhost:3001","localhost:3001")));
  process.env.NOXTEZ_LOCAL_DB="0";
  assert.throws(()=>requireOrigin(req(alias,"localhost:3000")));
 }finally{
  if(oldDB===undefined)delete process.env.NOXTEZ_LOCAL_DB;else process.env.NOXTEZ_LOCAL_DB=oldDB;
  if(original===undefined)delete process.env.SITE_URL;else process.env.SITE_URL=original;
 }
});

