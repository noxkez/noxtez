import assert from "node:assert/strict";
import test from "node:test";

import { inspectData, runData } from "../src/engine/file-workbench-data";

const file = (name: string, value: string) => new File([value], name);

test("CSV inspection and a chained cleanup preserve leading zeros and report only counts", async () => {
  const input = file("weekly.csv", '\uFEFFid,notes,email,region\r\n0001," a ""note"" ",client@example.test,\r\n0001,"a ""note""",client@example.test,\r\n0002,"multi\r\nline",,South');
  const inspection = await inspectData(input);
  assert.equal(inspection.kind, "csv");
  assert.ok(inspection.summary.includes("1 cells have surrounding whitespace."));
  assert.ok(inspection.warnings[0].includes("2 likely email addresses"));
  assert.ok(!JSON.stringify(inspection).includes("client@example.test"));
  const output = await runData(input, [
    { id: "csv-trim" }, { id: "csv-deduplicate" }, { id: "csv-mask-emails" },
    { id: "csv-fill-blanks", options: { value: "Unknown" } }, { id: "csv-to-json" },
  ]);
  assert.equal(output.name, "weekly-clean.json");
  assert.deepEqual(JSON.parse(await output.blob.text()), [
    { id: "0001", notes: 'a "note"', email: "[REDACTED]", region: "Unknown" },
    { id: "0002", notes: "multi\r\nline", email: "Unknown", region: "South" },
  ]);
  assert.ok(output.summary.includes("Removed 1 exact duplicate rows."));
  assert.match(await input.text(), /client@example\.test/);
});

test("TSV retains delimiter, quoted values and spreadsheet protection; numbers stay exact", async () => {
  const input = file("export.TSV", 'id\tnote\r\n0001\t"quoted\tvalue"\r\n0002\t=1+1\r\n0003\t-10.25\r\n0004\t-2,5\r\n0005\t""');
  const output = await runData(input, [{ id: "csv-trim" }]);
  assert.equal(output.name, "export-clean.tsv");
  assert.equal(await output.blob.text(), 'id\tnote\r\n0001\t"quoted\tvalue"\r\n0002\t\'=1+1\r\n0003\t-10.25\r\n0004\t-2,5\r\n0005\t');
  assert.equal(output.summary.filter(line => line.includes("apostrophe")).length, 1);
});

test("JSON keeps numeric lexemes, preserves array order, handles hostile field names and masks likely credentials", async () => {
  const input = file("report.json", '{"z":900719925474099312345,"9":-0,"2":1.12345678901234567,"list":[{"__proto__":3,"b":"Bearer fake-token-for-example","a":1e400}],"api_key":"SYNTHETIC","object":{"connection_string":{"sensitive":true}}}');
  const inspection = await inspectData(input);
  assert.equal(inspection.kind, "json");
  assert.ok(inspection.warnings[0].includes("3 likely credential"));
  assert.ok(!JSON.stringify(inspection).includes("SYNTHETIC"));
  const output = await runData(input, [{ id: "json-sort-keys" }, { id: "json-mask-secrets" }, { id: "json-minify" }]);
  assert.equal(await output.blob.text(), '{"2":1.12345678901234567,"9":-0,"api_key":"[REDACTED]","list":[{"__proto__":3,"a":1e400,"b":"[REDACTED]"}],"object":{"connection_string":"[REDACTED]"},"z":900719925474099312345}');
});

test("flat JSON conversion creates union headers, preserves exact lexemes, and distinguishes blank from false", async () => {
  const input = file("data.json", '[{"id":900719925474099312345,"state":false},{"note":"value,with commas","state":null}]');
  const output = await runData(input, [{ id: "json-to-csv" }]);
  assert.equal(await output.blob.text(), 'id,state,note\r\n900719925474099312345,false,\r\n,,"value,with commas"');
});

test("rejects unsupported shape, ambiguous headers, invalid bytes, invalid action ordering, and duplicate JSON keys", async () => {
  await assert.rejects(runData(file("rows.csv", "id,id\r\n1,2"), [{ id: "csv-to-json" }]), /unique/);
  await assert.rejects(runData(file("rows.csv", "id,note\r\n1"), [{ id: "csv-to-json" }]), /field count/);
  await assert.rejects(runData(file("rows.csv", "id,note"), [{ id: "csv-to-json" }]), /header-only/);
  await assert.rejects(inspectData(file("oops.csv", 'id,note\r\n1,"no close')), /Unclosed quoted cell/);
  await assert.rejects(inspectData(file("oops.json", '{"a":1,"\\u0061":2}')), /duplicate object keys/);
  await assert.rejects(inspectData(file("oops.json", "[1,]")), /Invalid JSON/);
  await assert.rejects(inspectData(file("oops.json", '{"bad":"\\q"}')), /Invalid JSON/);
  await assert.rejects(inspectData(new File([new Uint8Array([0xff])], "bytes.json")), /UTF-8/);
  await assert.rejects(runData(file("rows.json", '[{"info":["nested"]}]'), [{ id: "json-to-csv" }]), /does not flatten/);
  await assert.rejects(runData(file("rows.csv", "id\r\n1"), [{ id: "json-minify" }]), /does not work/);
  await assert.rejects(runData(file("rows.csv", "id\r\n1"), [{ id: "csv-fill-blanks" }]), /nonblank fill value/);
});

test("supports a large text scalar without regular expression stack overflow", async () => {
  const value = "a".repeat(320_000);
  const input = file("large.json", JSON.stringify(value));
  const output = await runData(input, [{ id: "json-mask-secrets" }, { id: "json-minify" }]);
  assert.equal(await output.blob.text(), JSON.stringify(value));
});
