import assert from "node:assert/strict";
import test from "node:test";
import {csvSchemaReport,readCsvForValidation,validateCsvSchema,type CsvSchemaRule} from "../src/engine/csv-schema";

test("checks types, presence and uniqueness without exposing input values",()=>{
  const csv = '\uFEFFid,amount,issued,active,note\r\n001,10.20,2024-02-29,TRUE,"a,b"\r\n001,1e4,2023-02-29,no,"quoted\nnewline"\r\n002, ,1900-02-29,false,\r\n003,-.5,2000-02-29,FALSE,\r\n';
  const rules: CsvSchemaRule[] = [
    {column:"id",type:"Text",required:true,unique:true},
    {column:"amount",type:"Decimal number",required:true,unique:false},
    {column:"issued",type:"Date (YYYY-MM-DD)",required:false,unique:false},
    {column:"active",type:"Boolean (true/false)",required:false,unique:false},
  ];
  const result = validateCsvSchema(readCsvForValidation(csv),rules);
  assert.equal(result.issueCount,6);
  assert.equal(result.invalidRecords,2);
  assert.equal(result.recordCount,4);
  assert.deepEqual(result.issues.map(({record,column,code})=>[record,column,code]),[
    [3,"id","duplicate"],[3,"amount","type"],[3,"issued","type"],[3,"active","type"],
    [4,"amount","required"],[4,"issued","type"],
  ]);
  const report=csvSchemaReport(result.issues);
  assert.match(report,/3,id,duplicate,Unique value; first appears in record 2/);
  assert.doesNotMatch(report,/001|1e4|1900|quoted/);
});

test("retains exact uniqueness keys, validates precise integer text, and neutralizes export formulas",()=>{
  const csv=readCsvForValidation('=column,n\nA,00000000001231321231231\na,-12\n" A",12\nA,1.2\n');
  const result=validateCsvSchema(csv,[
    {column:"=column",type:"Text",required:false,unique:true},
    {column:"n",type:"Whole number",required:false,unique:false},
  ]);
  assert.equal(result.invalidRecords,1);
  assert.equal(result.issueCount,2);
  assert.match(csvSchemaReport(result.issues), /5,'=column,duplicate/);
});

test("rejects malformed CSV, unknown rules and overlarge inputs",()=>{
  assert.throws(()=>readCsvForValidation("a,b\n1"),/different field count/);
  assert.throws(()=>readCsvForValidation("a,a\n1,2"),/unique/);
  assert.throws(()=>readCsvForValidation("a\n"+"✓".repeat(333_334)),/no larger than/);
  const csv=readCsvForValidation("a\nx");
  assert.throws(()=>validateCsvSchema(csv,[]),/at least one/);
  assert.throws(()=>validateCsvSchema(csv,[{column:"missing",type:"Text",required:true,unique:false}]),/missing/);
  const rule={column:"a",type:"Text",required:true,unique:false} as const;
  assert.throws(()=>validateCsvSchema(csv,[rule,rule]),/per column/);
});

test("caps exported details but counts all invalid records and issues",()=>{
  const csv=readCsvForValidation("id\n"+"x\n".repeat(10_002));
  const result=validateCsvSchema(csv,[{column:"id",type:"Whole number",required:false,unique:false}]);
  assert.equal(result.issueCount,10_002);
  assert.equal(result.invalidRecords,10_002);
  assert.equal(result.issues.length,10_000);
});
