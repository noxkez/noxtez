import test from "node:test";
import assert from "node:assert/strict";
import {parseCsv} from "../src/engine/csv";
import {appendCsvFiles,splitCsvFile} from "../src/engine/csv-file-batch";

const file=(text:string,name="Orders.csv")=>({text,name});

test("CSV split keeps records intact across commas, line breaks, BOM and UTF-8 headers",()=>{
  const parts=splitCsvFile(file('\uFEFFid,label\r\n001,"Paris,\r\nFrance"\r\n002,東京\r\n003,-1.5'),{by:"rows",size:2});
  assert.deepEqual(parts.map(({name,rows})=>[name,rows]),[["Orders-part-001.csv",2],["Orders-part-002.csv",1]]);
  assert.deepEqual(parseCsv(parts[0].text),{headers:["id","label"],data:[["001","Paris,\r\nFrance"],["002","東京"]]});
  assert.deepEqual(parseCsv(parts[1].text).data,[["003","-1.5"]]);
});

test("CSV split groups exact values in first appearance order and retains empty groups",()=>{
  const parts=splitCsvFile(file("label;qty\né;1\n;2\né;3\nE;4\n ;5"),{by:"column",column:"label"},";");
  assert.deepEqual(parts.map(part=>[part.label,part.rows]),[["é",2],["(Empty)",1],["E",1],["(Whitespace only)",1]]);
  assert.deepEqual(parseCsv(parts[0].text,";").data,[["é","1"],["é","3"]]);
  assert.equal(new Set(parts.map(part=>part.name)).size,4);
});

test("CSV append aligns exact headers in any order and retains duplicates",()=>{
  const part=appendCsvFiles([file("id,amount\n001,18"),file("amount,id\n18,001\n20,003","More.csv")],"match");
  assert.equal(part.rows,3);
  assert.equal(part.text,"id,amount\r\n001,18\r\n001,18\r\n003,20");
});

test("CSV append unions columns or rejects different headers in strict mode",()=>{
  const sources=[file("ID\tprice\n01\t2"),file("price\tcity\n3\tSão Paulo","Other.csv")];
  assert.throws(()=>appendCsvFiles(sources,"match","\t"),/Other.csv does not have the same headers/);
  assert.equal(appendCsvFiles(sources,"union","\t").text,"ID\tprice\tcity\r\n01\t2\t\r\n\t3\tSão Paulo");
});

test("Spreadsheet-safe CSV export is default and can be disabled for literal values",()=>{
  const input=file('id,entry\nA,=1+2\nB,-2.5\nC,"  @SUM(0)"\nD,"\\..."');
  const parts=splitCsvFile(input,{by:"rows",size:10});
  assert.deepEqual(parseCsv(parts[0].text).data,[["A","'=1+2"],["B","-2.5"],["C","'  @SUM(0)"],["D","\\..."]]);
  assert.equal(parseCsv(splitCsvFile(input,{by:"rows",size:10},",",false)[0].text).data[0][1],"=1+2");
});

test("CSV file operations reject oversize parts, empty tables and ragged rows",()=>{
  assert.throws(()=>splitCsvFile(file("header"),{by:"rows",size:1}),/no rows/);
  assert.throws(()=>splitCsvFile(file("header\nrow"),{by:"rows",size:1.5}),/whole number/);
  assert.throws(()=>splitCsvFile(file("header\n"+"a\n".repeat(101)),{by:"rows",size:1}),/100 output files/);
  assert.throws(()=>splitCsvFile(file("a,b\nz"),{by:"column",column:"a"}),/Orders.csv: CSV record 2/);
  assert.throws(()=>appendCsvFiles([file("a\n1")],"match"),/Choose 2/);
});


test("CSV split and append retain a final blank record in one-column files",()=>{
  const blank = file('id\n""');
  const split = splitCsvFile(blank,{by:"rows",size:2})[0];
  assert.deepEqual(parseCsv(split.text).data,[[""]]);
  const combined = appendCsvFiles([file("id\n1"),blank],"match");
  assert.deepEqual(parseCsv(combined.text).data,[["1"],[""]]);
});
