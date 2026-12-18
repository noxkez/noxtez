export const csvDelimiters = {comma:",",semicolon:";",tab:"\t",pipe:"|"} as const;
export type CsvDelimiter = typeof csvDelimiters[keyof typeof csvDelimiters];
export function parseDelimitedRows(text: string, delimiter: CsvDelimiter = ",") {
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
  return rows;
}
export function parseCsv(text: string, delimiter: CsvDelimiter = ",") {
  const [headers, ...data] = parseDelimitedRows(text, delimiter);
  if (!headers?.length || headers.some(header => !header.trim()) || new Set(headers).size !== headers.length) throw new Error("Provide a CSV header row with unique, nonempty names.");
  for (const [index, cells] of data.entries()) {
    if (cells.length !== headers.length) throw new Error("CSV record " + (index + 2) + " has a different field count than the header.");
  }
  return { headers, data };
}
export function encodeCsv(rows: unknown[][], delimiter: CsvDelimiter = ",", retainEmptyRecords = false) {
  return rows.map(row => row.map(value => {
    let cell = String(value ?? "");
    if (typeof value === "string" && /^[\s\u0000-\u001f]*[=+@-]/u.test(cell)) cell = "'" + cell;
    return (retainEmptyRecords && row.length === 1 && cell === "") || cell.includes(delimiter) || /["\n\r]/.test(cell) ? '"' + cell.replaceAll('"','""') + '"' : cell;
  }).join(delimiter)).join("\r\n");
}


// Keep literal signed decimals (including regional comma decimals) intact. Guard
// expression-like text and leading spreadsheet control characters before export.
export function encodeSpreadsheetData(rows: readonly (readonly string[])[], delimiter: CsvDelimiter = ",") {
  const output=rows.map(row=>row.map(value=>{
    if (/^[+-](?:[0-9]+(?:[.,][0-9]*)?|[.,][0-9]+)(?:e[+-]?[0-9]+)?$/iu.test(value))
      return {toString:()=>value};
    return /^[\t\r\n]/u.test(value) ? "'"+value : value;
  }));
  return encodeCsv(output,delimiter,true);
}

export function convertDelimited(text:string, from:CsvDelimiter, to:CsvDelimiter) {
  const rows=parseDelimitedRows(text,from);
  return {text:encodeSpreadsheetData(rows,to),rows:rows.length};
}
