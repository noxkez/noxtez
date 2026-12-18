import test from "node:test";
import assert from "node:assert/strict";
import {parseCsv} from "../src/engine/csv";
import {runText} from "../src/engine/text";

const dedupe = (text: string) => runText({id:"csv-dedupe",text,values:{},files:[]});

test("CSV dedupe preserves signed settlement amounts and unique record order", async () => {
 const result = await dedupe('Order,Net\r\n0001,-12.50\r\n0001,-12.50\r\n0002,+0.25\r\n0003,-9007199254740993.01');
 assert.deepEqual(parseCsv(result.text ?? "").data, [["0001","-12.50"],["0002","+0.25"],["0003","-9007199254740993.01"]]);
});

test("CSV dedupe retains a final blank one-column record and neutralizes expressions", async () => {
 const result = await dedupe('Value\r\n"one\nrecord"\r\n+2+2\r\n"\tleading control"\r\n""\r\n""');
 assert.deepEqual(parseCsv(result.text ?? "").data, [["one\nrecord"],["'+2+2"],["'\tleading control"],[""]]);
});
