import {encodeCsv, parseCsv} from "./csv";

export const csvSchemaTypes = ["Text","Whole number","Decimal number","Date (YYYY-MM-DD)","Boolean (true/false)"] as const;
export type CsvSchemaType = typeof csvSchemaTypes[number];
export type CsvSchemaRule = {column: string; type: CsvSchemaType; required: boolean; unique: boolean};
type CsvSchemaIssue = {record: number; column: string; code: "required" | "type" | "duplicate"; expected: string};
export const csvSchemaMaxBytes = 1_000_000;
export const csvSchemaMaxIssues = 10_000;

export function readCsvForValidation(source: string) {
  if (source.length > csvSchemaMaxBytes || new TextEncoder().encode(source).length > csvSchemaMaxBytes)
    throw new Error("Use CSV input no larger than 1 MB.");
  const table = parseCsv(source);
  if (table.headers.length > 200 || table.data.length > 100_000)
    throw new Error("Use at most 200 columns and 100,000 data records.");
  return table;
}
function validDate(value: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const year = +m[1], month = +m[2], day = +m[3];
  const feb = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
  const days = [31,feb,31,30,31,30,31,31,30,31,30,31];
  return year > 0 && month >= 1 && month <= 12 && day >= 1 && day <= days[month-1];
}
function matches(type: CsvSchemaType, value: string) {
  switch (type) {
    case "Text": return true;
    case "Whole number": return /^[+-]?[0-9]+$/.test(value);
    case "Decimal number": return /^[+-]?(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)$/.test(value);
    case "Date (YYYY-MM-DD)": return validDate(value);
    case "Boolean (true/false)": return /^(true|false)$/i.test(value);
  }
}
export function validateCsvSchema(table: ReturnType<typeof readCsvForValidation>, rules: CsvSchemaRule[]) {
  const active = rules.filter(rule => rule.required || rule.unique || rule.type !== "Text");
  if (!active.length) throw new Error("Set at least one validation rule.");
  if (new Set(active.map(rule => rule.column)).size !== active.length) throw new Error("Only one rule set can be applied per column.");
  const checks = active.map(rule => {
    const index = table.headers.indexOf(rule.column);
    if (index < 0) throw new Error("A validation rule names a column missing from the CSV.");
    if (!csvSchemaTypes.includes(rule.type)) throw new Error("A validation rule has an unknown data type.");
    return {rule,index,seen:rule.unique ? new Map<string,number>() : undefined};
  });
  const issues: CsvSchemaIssue[] = [];
  let issueCount = 0, invalidRecords = 0;
  for (const [rowIndex,row] of table.data.entries()) {
    const record = rowIndex + 2;
    const start = issueCount;
    function add(column: string, code: CsvSchemaIssue["code"], expected: string) {
      issueCount++;
      if (issues.length < csvSchemaMaxIssues) issues.push({record,column,code,expected});
    }
    for (const {rule,index,seen} of checks) {
      const raw = row[index], value = raw.trim();
      if (!value) {
        if (rule.required) add(rule.column,"required","Nonblank value");
        continue;
      }
      if (!matches(rule.type,value)) add(rule.column,"type",rule.type);
      if (seen) {
        const previous = seen.get(raw);
        if (previous !== undefined) add(rule.column,"duplicate","Unique value; first appears in record " + previous);
        else seen.set(raw, record);
      }
    }
    if (issueCount !== start) invalidRecords++;
  }
  return {issues,issueCount,invalidRecords,recordCount:table.data.length,checkedColumns:checks.length};
}
export function csvSchemaReport(issues: CsvSchemaIssue[]) {
  return encodeCsv([["Record","Column","Issue","Expected"],...issues.map(issue=>[issue.record,issue.column,issue.code,issue.expected])]);
}
