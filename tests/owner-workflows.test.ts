import test from "node:test";
import assert from "node:assert/strict";
import { isHomeSlotCount,saveOwnerChange } from "../src/lib/owner-save";

test("only explicit integer slot counts are accepted; zero deliberately hides the board",()=>{
  for(const valid of [0,1,5,24]) assert.equal(isHomeSlotCount(valid),true);
  for(const invalid of [null,undefined,false,true,"", "0","5",[],{},NaN,Infinity,1.5,-1,25])
    assert.equal(isHomeSlotCount(invalid),false,String(invalid));
});

test("a committed save remains accepted if the dashboard reload fails",async()=>{
  let writes=0, reads=0;
  const refresh=async()=>{if(++reads===1)throw new Error("read failed");};
  const status=await saveOwnerChange(async()=>{writes++;},refresh);
  assert.equal(status,"saved_needs_reload");
  await refresh();
  assert.equal(writes,1);
  assert.equal(reads,2);
});

test("a failed write is reported as failed and does not reload",async()=>{
  let reads=0;
  await assert.rejects(saveOwnerChange(async()=>{throw new Error("write failed");},async()=>{reads++;}),/write failed/);
  assert.equal(reads,0);
});

test("a successful write and reload are reported as saved",async()=>{
  const order:string[]=[];
  assert.equal(await saveOwnerChange(async()=>{order.push("write");},async()=>{order.push("read");}),"saved");
  assert.deepEqual(order,["write","read"]);
});
