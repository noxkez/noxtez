import test from "node:test";
import assert from "node:assert/strict";
import {parseCsv} from "../src/engine/csv";
import {encodeReshapedCsv,pivotCsv,unpivotCsv} from "../src/engine/csv-reshape";

test("pivot sums signed decimals exactly, counts duplicates, and distinguishes blank from zero",()=>{
 const table=parseCsv("Group,Period,Amount\n001,Q1,9007199254740993.10\n001,Q1,0.20\n002,Q2,-1.25\n002,Q1,0");
 const pivot=pivotCsv(table,0,1,2);
 assert.deepEqual(pivot,{headers:["Group","Q1","Q2"],data:[["001","9007199254740993.3",""],["002","0","-1.25"]]});
 assert.match(encodeReshapedCsv(pivot,true),/002,0,-1\.25/);
 assert.deepEqual(pivotCsv(table,0,1).data,[["001","2",""],["002","1","1"]]);
 assert.throws(()=>pivotCsv(table,0,0,2),/different columns/);
 assert.throws(()=>pivotCsv(parseCsv("G,P,V\nx,a,\nx,b,2"),0,1,2),/Record 2/);
});
test("unpivot preserves IDs and blanks, disambiguates output names, and neutralizes formula prefixes",()=>{
 const input=parseCsv("SKU,Column,Value,Q1,Q2\n0001,name,=1+1,,8");
 const output=unpivotCsv(input,[3,4,4]);
 assert.deepEqual(output,{headers:["SKU","Column","Value","Column (2)","Value (2)"],data:[["0001","name","=1+1","Q1",""],["0001","name","=1+1","Q2","8"]]});
 assert.match(encodeReshapedCsv(output,false),/0001,name,'=1\+1,Q1,/);
 assert.throws(()=>unpivotCsv(input,[]),/at least one/);
});
test("pivot uses unique headers even when values collide with labels",()=>{
 const input=parseCsv("Group,Label\nx,Group\nx,\nx,(blank)");
 assert.deepEqual(pivotCsv(input,0,1).headers,["Group","Group (2)","(blank)","(blank) (2)"]);
});
