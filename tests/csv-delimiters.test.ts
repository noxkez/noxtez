import test from "node:test";
import assert from "node:assert/strict";
import {csvDelimiters,convertDelimited,encodeCsv,parseCsv,parseDelimitedRows} from "../src/engine/csv";
test("handles BOM, quoted regional delimiters, newline and escaped quotes",()=>{
 const rows=parseDelimitedRows('\ufeffid;note;price\r\n001;"tea; “” and ""coffee""\nnext";1,25',csvDelimiters.semicolon);
 assert.deepEqual(rows,[["id","note","price"],["001",'tea; “” and "coffee"\nnext',"1,25"]]);
 const out=encodeCsv(rows,csvDelimiters.tab,true);
 assert.deepEqual(parseDelimitedRows(out,csvDelimiters.tab),rows);
 assert.deepEqual(parseCsv("a;b\r\n1;2",";"),{headers:["a","b"],data:[["1","2"]]});
});
test("retains ragged, headerless and final empty records, and escapes spreadsheet formulas",()=>{
 const rows=parseDelimitedRows('plain|=1+1\n"with\tseparator"\n""','|');
 assert.deepEqual(rows,[["plain","=1+1"],["with\tseparator"],[""]]);
 assert.deepEqual(parseDelimitedRows(encodeCsv(rows,"\t",true),"\t"),[["plain","'=1+1"],["with\tseparator"],[""]]);
 assert.throws(()=>parseDelimitedRows('a;"bad',';'),/unclosed/);
 assert.throws(()=>parseDelimitedRows('a;"text"x',';'),/closing quote/);
});

test("converter retains signed numbers and guards spreadsheet expressions",()=>{
 const output=convertDelimited('amount;note\n-1,25;+2+2\n+1.20;"\tbad"',';',',');
 assert.equal(output.rows,3);
 assert.deepEqual(parseDelimitedRows(output.text),[["amount","note"],["-1,25","'+2+2"],["+1.20","'\tbad"]]);
});
