import { encodeCsv, parseCsv } from "./csv";

export const statuses = ["matched", "left-only", "right-only", "duplicate", "blank"] as const;
type Status = typeof statuses[number];
type Entry = { status: Status; key: string; left: number[]; right: number[] };
export const maxCsvBytes = 1_000_000;
export function compareCsv(
  left: ReturnType<typeof parseCsv>, leftColumn: number,
  right: ReturnType<typeof parseCsv>, rightColumn: number,
) {
  if (!Number.isInteger(leftColumn) || !Number.isInteger(rightColumn) ||
      left.headers[leftColumn] === undefined || right.headers[rightColumn] === undefined)
    throw new Error("Choose a key column from each CSV.");
  const groups = new Map<string, {left: number[]; right: number[]}>();
  const blank: Entry[] = [];
  function scan(table: typeof left, column: number, side: "left" | "right") {
    table.data.forEach((row, i) => {
      const key = row[column];
      if (!key.trim()) {
        blank.push({status: "blank", key: "", left: side === "left" ? [i + 2] : [], right: side === "right" ? [i + 2] : []});
        return;
      }
      const group = groups.get(key) ?? {left: [], right: []};
      group[side].push(i + 2);
      groups.set(key, group);
    });
  }
  scan(left, leftColumn, "left");
  scan(right, rightColumn, "right");
  const entries: Entry[] = Array.from(groups, ([key, group]) => {
    const status = group.left.length > 1 || group.right.length > 1 ? "duplicate" :
      group.left.length && group.right.length ? "matched" : group.left.length ? "left-only" : "right-only";
    return {key, status, ...group};
  });
  entries.push(...blank);
  const counts = {matched: 0, "left-only": 0, "right-only": 0, duplicate: 0, blank: 0};
  for (const entry of entries) counts[entry.status]++;
  return {entries, counts};
}

export function reconciliationCsv(entries: Entry[]) {
  return encodeCsv([
    ["Status", "Key", "Left records", "Right records"],
    ...entries.map(entry => [entry.status, entry.key, entry.left.join("; "), entry.right.join("; ")]),
  ]);
}
