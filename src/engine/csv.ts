export type CsvDelimiter = "," | ";" | "\t";
export function parseCsv(text: string, delimiter: CsvDelimiter = ",") {
  type State = "start" | "value" | "quote" | "closing";
  let state: State = "start";
  let row: string[] = [];
  let value = "";
  const rows: string[][] = [];
  const cell = () => { row.push(value); value = ""; state = "start"; };
  const line = () => { cell(); rows.push(row); row = []; };
  text = text.replace(/^\uFEFF/, "");
  for (let index = 0; index < text.length; index++) {
    const ch = text[index];
    if (state === "quote") {
      if (ch === '"' && text[index + 1] === '"') { value += '"'; index++; }
      else if (ch === '"') state = "closing";
      else value += ch;
    } else if (ch === delimiter) cell();
    else if (ch === "\r" || ch === "\n") {
      line();
      if (ch === "\r" && text[index + 1] === "\n") index++;
    } else if (state === "closing") throw new Error("Only a delimiter or line break may follow a closing quote.");
    else if (ch === '"') {
      if (state !== "start") throw new Error("Quotes must enclose an entire CSV field.");
      state = "quote";
    } else { value += ch; state = "value"; }
  }
  if (state === "quote") throw new Error("The CSV contains an unclosed quoted field.");
  if (row.length || state !== "start") line();
  const [headers, ...data] = rows;
  if (!headers?.length || headers.some(header => !header.trim()) || new Set(headers).size !== headers.length) throw new Error("Provide a CSV header row with unique, nonempty names.");
  for (const [index, cells] of data.entries()) {
    if (cells.length !== headers.length) throw new Error("CSV record " + (index + 2) + " has a different field count than the header.");
  }
  return { headers, data };
}
export function encodeCsv(rows: unknown[][]) {
  return rows.map(row => row.map(value => {
    let cell = String(value ?? "");
    if (typeof value === "string" && /^[\s\u0000-\u001f]*[=+@-]/u.test(cell)) cell = "'" + cell;
    return /[",\n\r]/.test(cell) ? '"' + cell.replaceAll('"','""') + '"' : cell;
  }).join(",")).join("\r\n");
}

