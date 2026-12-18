import { encodeCsv, parseCsv } from "./csv";

export const statuses = ["matched", "left-only", "right-only", "duplicate", "blank"] as const;
type Status = typeof statuses[number];
type Side = "left" | "right";
type Table = ReturnType<typeof parseCsv>;
type Columns = number | readonly number[];
type AmountColumns = Record<Side, number>;
type Amount = { status: "equal" | "different"; left: string; right: string; delta: string } |
  { status: "invalid"; left: string; right: string; invalid: Side[] };
export type ReconciliationEntry = {
  status: Status; key: string; left: number[]; right: number[];
  keyParts?: string[]; amount?: Amount;
};
export const maxCsvBytes = 1_000_000;
export const maxKeyPairs = 5;
export const maxReconciliationReportBytes = 16_000_000;
const maxAdvancedRecords = 100_000;
const amountScale = 1_000_000_000_000n;
const validColumn = (table: Table, column: number) => Number.isInteger(column) && table.headers[column] !== undefined;

function decimal(text: string) {
  const value = text.trim();
  const match = /^([+-]?)(?:(\d{1,24})(?:\.(\d{0,12}))?|\.(\d{1,12}))$/.exec(value);
  if (!match) return null;
  const fraction = (match[3] ?? match[4] ?? "").padEnd(12, "0");
  const units = (match[1] === "-" ? -1n : 1n) * (BigInt(match[2] ?? "0") * amountScale + BigInt(fraction));
  return {value, units};
}
function amountLabel(units: bigint) {
  const magnitude = units < 0n ? -units : units;
  const fraction = (magnitude % amountScale).toString().padStart(12, "0").replace(/0+$/, "");
  return (units < 0n ? "-" : "") + (magnitude / amountScale) + (fraction ? "." + fraction : "");
}

export function compareCsv(
  left: Table, leftColumns: Columns,
  right: Table, rightColumns: Columns,
  amountColumns?: AmountColumns,
) {
  const leftKeys = typeof leftColumns === "number" ? [leftColumns] : leftColumns;
  const rightKeys = typeof rightColumns === "number" ? [rightColumns] : rightColumns;
  const keyCount = leftKeys.length;
  if (!keyCount || keyCount !== rightKeys.length || keyCount > maxKeyPairs ||
    leftKeys.some(key => !validColumn(left,key)) || rightKeys.some(key => !validColumn(right,key))) {
    throw new Error("Choose a key column from each CSV for every pair (up to five pairs).");
  }
  if (new Set(leftKeys).size !== keyCount || new Set(rightKeys).size !== keyCount) {
    throw new Error("Choose a different key column for each pair on each side.");
  }
  if (amountColumns && (!validColumn(left,amountColumns.left) || !validColumn(right,amountColumns.right))) {
    throw new Error("Choose an amount column from each CSV.");
  }
  if ((keyCount > 1 || amountColumns) && Math.max(left.data.length,right.data.length) > maxAdvancedRecords) {
    throw new Error("Advanced comparison supports up to 100,000 data records per CSV.");
  }

  const groups = new Map<string,{parts:string[];left:number[];right:number[]}>();
  const blank: ReconciliationEntry[] = [];
  const displayKey = (parts: string[]) => keyCount === 1 ? parts[0] : parts.map(part => part.trim() ? part : "(blank)").join(" · ");
  function scan(table: Table, columns: readonly number[], side: Side) {
    table.data.forEach((row,i) => {
      const parts = columns.map(column => row[column]);
      if (parts.some(part => !part.trim())) {
        blank.push({
          status:"blank",key:keyCount === 1 ? "" : displayKey(parts),
          left:side === "left" ? [i + 2] : [],right:side === "right" ? [i + 2] : [],
          ...(keyCount > 1 ? {keyParts:parts} : {}),
        });
        return;
      }
      // An ordered JSON tuple cannot collide when a key contains delimiters or quotes.
      const identifier = keyCount === 1 ? parts[0] : JSON.stringify(parts);
      const group = groups.get(identifier) ?? {parts,left:[],right:[]};
      group[side].push(i + 2);
      groups.set(identifier,group);
    });
  }
  scan(left,leftKeys,"left");
  scan(right,rightKeys,"right");
  const counts = {matched:0,"left-only":0,"right-only":0,duplicate:0,blank:0};
  const amountCounts = {equal:0,different:0,invalid:0};
  const entries: ReconciliationEntry[] = Array.from(groups.values(),group => {
    const status = group.left.length > 1 || group.right.length > 1 ? "duplicate" :
      group.left.length && group.right.length ? "matched" : group.left.length ? "left-only" : "right-only";
    const entry: ReconciliationEntry = {
      key:displayKey(group.parts),status,left:group.left,right:group.right,
      ...(keyCount > 1 ? {keyParts:group.parts} : {}),
    };
    if (amountColumns && status === "matched") {
      const leftRaw = left.data[group.left[0] - 2][amountColumns.left];
      const rightRaw = right.data[group.right[0] - 2][amountColumns.right];
      const a = decimal(leftRaw), b = decimal(rightRaw);
      if (a && b) {
        const delta = b.units - a.units;
        entry.amount = {status:delta === 0n ? "equal" : "different",left:a.value,right:b.value,delta:amountLabel(delta)};
      } else {
        const invalid: Side[] = [];
        if (!a) invalid.push("left");
        if (!b) invalid.push("right");
        entry.amount = {status:"invalid",left:leftRaw,right:rightRaw,invalid};
      }
      amountCounts[entry.amount.status]++;
    }
    counts[status]++;
    return entry;
  });
  // Avoid spreading up to a million blank rows from a narrow input.
  for (const entry of blank) entries.push(entry);
  counts.blank = blank.length;
  return {entries, counts, amountCounts, keyCount, comparesAmounts:!!amountColumns};
}

export function reconciliationIssue(entry: ReconciliationEntry): string {
  if (entry.status === "blank") return "Fill the missing key field(s) in the listed record.";
  if (entry.status === "left-only") return "Look for the missing record in the right CSV.";
  if (entry.status === "right-only") return "Look for the missing record in the left CSV.";
  if (entry.status === "duplicate") {
    const side = entry.left.length > 1 && entry.right.length > 1 ? "both CSVs" : entry.left.length > 1 ? "the left CSV" : "the right CSV";
    return "Resolve duplicate keys in " + side + " before comparing amounts.";
  }
  if (entry.amount?.status === "invalid") {
    const side = entry.amount.invalid.length > 1 ? "both CSVs" : "the " + entry.amount.invalid[0] + " CSV";
    return "Check the amount in " + side + "; use a plain decimal.";
  }
  if (entry.amount?.status === "different") return "Review the amount difference (right minus left).";
  return "";
}

function reportText(value: string) {
  // Preserve raw text, but inspect normalized prefixes so full-width formula
  // markers cannot reach a spreadsheet parser as executable cells.
  return /^[\t\r\n]/u.test(value) || /^[\s\u0000-\u001f]*[=+@-]/u.test(value.normalize("NFKC")) ? "'" + value : value;
}
const exactNumber = (value: string) => ({toString:() => value});
export function reconciliationCsv(
  entries: ReconciliationEntry[],
  options: {keyCount:number;comparesAmounts:boolean} = {keyCount:1,comparesAmounts:false},
) {
  const {keyCount,comparesAmounts} = options;
  if (!Number.isInteger(keyCount) || keyCount < 1 || keyCount > maxKeyPairs) throw new Error("Choose up to five key pairs.");
  const advanced = keyCount > 1 || comparesAmounts;
  const columnNames = keyCount === 1 ? ["Key"] : Array.from({length:keyCount},(_,i) => "Key " + (i + 1));
  const header = ["Status",...columnNames,"Left records","Right records",
    ...(comparesAmounts ? ["Amount status","Left amount","Right amount","Delta (right minus left)"] : []),
    ...(advanced ? ["Action"] : [])];
  const output = [encodeCsv([header])];
  let bytes = output[0].length;
  const encoder = new TextEncoder();
  for (const entry of entries) {
    const keys = keyCount === 1 ? [entry.key] : entry.keyParts ?? [];
    const cells: unknown[] = [
      entry.status,...Array.from({length:keyCount},(_,i) => reportText(keys[i] ?? "")),
      entry.left.join("; "),entry.right.join("; "),
    ];
    if (comparesAmounts) {
      const amount = entry.amount;
      if (amount?.status === "invalid") cells.push(amount.status,reportText(amount.left),reportText(amount.right),"");
      else if (amount) cells.push(amount.status,exactNumber(amount.left),exactNumber(amount.right),exactNumber(amount.delta));
      else cells.push("not-compared","","","");
    }
    if (advanced) cells.push(reconciliationIssue(entry));
    const line = encodeCsv([cells]);
    bytes += encoder.encode(line).length + 2;
    if (bytes > maxReconciliationReportBytes) {
      throw new Error("The reconciliation report would exceed 16 MB. Compare smaller batches to download all records.");
    }
    output.push(line);
  }
  return output.join("\r\n");
}
