import { encodeSpreadsheetData } from "./csv";

export type DataKind = "csv" | "json";
export type DataStep = { id: string; options?: Record<string, string | number | boolean> };
type DataAction = {
  id: string; label: string; description: string;
  option?: { key: string; label: string; placeholder?: string };
  outputKind?: DataKind;
};

export const dataActions: Record<DataKind, readonly DataAction[]> = {
  csv: [
    { id: "csv-trim", label: "Trim spaces", description: "Remove whitespace at the start and end of each data cell." },
    { id: "csv-deduplicate", label: "Remove duplicate rows", description: "Keep the first occurrence of each exactly matching row." },
    { id: "csv-fill-blanks", label: "Fill blank cells", description: "Fill empty or whitespace-only data cells without changing headers.", option: { key: "value", label: "Fill value", placeholder: "Enter a replacement, e.g. Unknown" } },
    { id: "csv-mask-emails", label: "Mask emails", description: "Replace common email address patterns, including matches in headers and notes. Review the result before sharing." },
    { id: "csv-to-json", label: "Convert to JSON", description: "Use the first row as field names. Keep cell values as strings, including leading zeros.", outputKind: "json" },
  ],
  json: [
    { id: "json-format", label: "Format JSON", description: "Indent nested items without rounding numbers." },
    { id: "json-minify", label: "Minify JSON", description: "Remove optional whitespace without changing numeric values." },
    { id: "json-sort-keys", label: "Sort keys", description: "Sort object keys recursively; preserve array order." },
    { id: "json-mask-secrets", label: "Mask likely secrets", description: "Mask known credential field names and common token patterns in values. Review before sharing; detection is not exhaustive." },
    { id: "json-to-csv", label: "Convert to CSV", description: "Export flat records with the union of their fields as headers; missing and null values become blanks.", outputKind: "csv" },
  ],
};

const INPUT_BYTES = 8 * 1024 * 1024;
const OUTPUT_SIZE = 24 * 1024 * 1024;
const MAX_CELLS = 500_000;
const MAX_ROWS = 100_000;
const MAX_COLUMNS = 2_000;
const MAX_NODES = 1_100_000;
const MAX_DEPTH = 80;
const masked = "[REDACTED]";
const emails = /(?<![a-z0-9_!#$%&'*+/=?^{}|~.-])[a-z0-9_!#$%&'*+/=?^{}|~-]{1,64}(?:\.[a-z0-9_!#$%&'*+/=?^{}|~-]{1,64}){0,16}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?){1,12}(?![a-z0-9-])/gi;
const secretKeys = new Set([
  "key", "apikey", "secret", "apisecret", "accesstoken", "refreshtoken", "authtoken",
  "idtoken", "bearertoken", "token", "privatekey", "secretkey", "clientsecret",
  "password", "passwd", "passphrase", "authorization", "credential", "credentials", "sessiontoken",
  "sessionid", "cookie", "setcookie", "databaseurl", "connectionstring", "awssecretaccesskey",
  "awsaccesskeyid", "xapikey", "openaiapikey", "anthropicapikey", "supabaseservicerolekey",
]);
const sensitiveKey = (key: string) => secretKeys.has(key.toLowerCase().replace(/[^a-z0-9]/g, ""));
const credentialPatterns = [
  /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----[\s\S]*?-----END (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/g,
  /\bBearer[ \t]+[a-z0-9._~+/=-]+/gi,
  /\b(?:gh[pousr]_[a-z0-9_]{15,}|github_pat_[a-z0-9_]{15,}|AKIA[A-Z0-9]{16}|xox[baprs]-[a-z0-9-]{10,}|sk_(?:live|test)_[a-z0-9]{12,}|sk-[a-z0-9_-]{16,})\b/gi,
];
function replaceCredentialPatterns(value: string, replace: () => string) {
  return credentialPatterns.reduce((text, pattern) => text.replace(pattern, replace), value);
}
const formulaLike = (value: string) =>
  (/^[\s\u0000-\u001f]*[=+@-]/u.test(value) || /^[\t\r\n]/u.test(value)) &&
  !/^[+-](?:[0-9]+(?:[.,][0-9]*)?|[.,][0-9]+)(?:e[+-]?[0-9]+)?$/iu.test(value);

type Table = { delimiter: "," | "\t"; rows: string[][] };
type Json =
  | { type: "literal"; raw: string }
  | { type: "string"; value: string }
  | { type: "array"; items: Json[] }
  | { type: "object"; pairs: Array<[string, Json]> };
type DocumentData =
  | { kind: "csv"; table: Table }
  | { kind: "json"; root: Json; pretty: boolean };

function parseTable(text: string, delimiter: Table["delimiter"]): Table {
  const rows: string[][] = [];
  let row: string[] = [];
  let i = 0;
  let cells = 0;
  const nextCell = (value: string) => {
    row.push(value);
    if (++cells > MAX_CELLS || row.length > MAX_COLUMNS) throw new Error("This table exceeds the workbench cell or column limit.");
  };
  while (i < text.length) {
    if (text[i] === '"') {
      const slices: string[] = [];
      let start = ++i;
      let closed = false;
      while (i < text.length) {
        if (text[i] !== '"') { i++; continue; }
        if (text[i + 1] === '"') {
          slices.push(text.slice(start, i + 1));
          start = i += 2;
        } else {
          slices.push(text.slice(start, i));
          i++;
          closed = true;
          break;
        }
      }
      if (!closed) throw new Error("Unclosed quoted cell in row " + (rows.length + 1) + ".");
      nextCell(slices.join(""));
    } else {
      const begin = i;
      while (i < text.length && text[i] !== delimiter && text[i] !== "\r" && text[i] !== "\n") {
        if (text[i] === '"') throw new Error("Unexpected quote in row " + (rows.length + 1) + ".");
        i++;
      }
      nextCell(text.slice(begin, i));
    }
    if (text[i] === delimiter) {
      i++;
      if (i < text.length) continue;
      nextCell("");
    } else if (i < text.length) {
      if (text[i] === "\r" && text[i + 1] === "\n") i += 2;
      else if (text[i] === "\n" || text[i] === "\r") i++;
      else throw new Error("Unexpected text after a quoted cell in row " + (rows.length + 1) + ".");
    }
    rows.push(row);
    if (rows.length > MAX_ROWS + 1) throw new Error("This table exceeds the workbench row limit.");
    row = [];
  }
  if (!rows.length) throw new Error("This table is empty.");
  return { delimiter, rows };
}

function parseJson(text: string): Json {
  // Keep each number's original token. JSON.parse would round large integers and high-precision decimals.
  const token = /-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?|true|false|null|[\[\]{},:]/y;
  let next = "";
  let nodes = 0;
  let at = 0;
  const fail = (): never => { throw new Error("Invalid JSON near character " + (at + 1) + "."); };
  const advance = () => {
    while (text[at] === " " || text[at] === "\t" || text[at] === "\r" || text[at] === "\n") at++;
    if (at >= text.length) { next = ""; return; }
    if (text[at] === '"') {
      const begin = at++;
      for (; at < text.length; at++) {
        if (text[at] === "\\") at++;
        else if (text[at] === '"') {
          next = text.slice(begin, ++at);
          return;
        }
      }
      fail();
    }
    token.lastIndex = at;
    const match = token.exec(text);
    if (!match) return fail();
    at = token.lastIndex;
    next = match[0];
  };
  const need = (character: string) => { if (next !== character) fail(); advance(); };
  const current = () => next;
  const string = (): string => {
    if (!next.startsWith('"')) return fail();
    let parsed: string;
    try { parsed = JSON.parse(next) as string; }
    catch { return fail(); }
    advance();
    return parsed;
  };
  const value = (depth: number): Json => {
    if (++nodes > MAX_NODES || depth > MAX_DEPTH) throw new Error("This JSON exceeds the workbench nesting or item limit.");
    if (next === "{") {
      advance();
      const pairs: Array<[string, Json]> = [];
      const keys = new Set<string>();
      if (current() !== "}") {
        do {
          const key = string();
          if (keys.has(key)) throw new Error("The JSON has duplicate object keys. Resolve them before editing to avoid data loss.");
          keys.add(key);
          need(":");
          pairs.push([key, value(depth + 1)]);
          if (current() !== ",") break;
          advance();
        } while (true);
      }
      need("}");
      return { type: "object", pairs };
    }
    if (next === "[") {
      advance();
      const items: Json[] = [];
      if (current() !== "]") {
        do {
          items.push(value(depth + 1));
          if (current() !== ",") break;
          advance();
        } while (true);
      }
      need("]");
      return { type: "array", items };
    }
    if (next.startsWith('"')) return { type: "string", value: string() };
    if (!next || !/^(?:[0-9-]|true$|false$|null$)/.test(next)) return fail();
    const raw = next;
    advance();
    return { type: "literal", raw };
  };
  advance();
  const root = value(0);
  if (next) fail();
  return root;
}

async function readDocument(file: File): Promise<DocumentData> {
  if (file.size > INPUT_BYTES) throw new Error("Data workbench files are limited to 8 MiB. Use the standalone tools or split the file first.");
  const extension = file.name.split(".").pop()?.toLowerCase();
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
  } catch {
    throw new Error("This file could not be read as UTF-8. Export it as UTF-8 and try again.");
  }
  if (extension === "json" || file.type === "application/json" && extension !== "csv" && extension !== "tsv") return { kind: "json", root: parseJson(text), pretty: true };
  if (extension === "csv" || extension === "tsv" || file.type === "text/csv" || file.type === "text/tab-separated-values") {
    if (text.includes("\u0000")) throw new Error("This file contains binary data. Export it as UTF-8 CSV or TSV.");
    const delimiter = extension === "tsv" || extension !== "csv" && file.type === "text/tab-separated-values" ? "\t" : ",";
    return { kind: "csv", table: parseTable(text, delimiter) };
  }
  throw new Error("Drop a CSV, TSV, or JSON file.");
}

function sameWidth({ rows }: Table) {
  return rows.slice(1).every(row => row.length === rows[0].length);
}

export async function inspectData(file: File) {
  const doc = await readDocument(file);
  const summary: string[] = [];
  const warnings: string[] = [];
  let label: string;
  if (doc.kind === "csv") {
    const { rows, delimiter } = doc.table;
    label = delimiter === "\t" ? "TSV" : "CSV";
    const [headers, ...data] = rows;
    let blank = 0, trim = 0, email = 0, formulas = 0, duplicates = 0;
    const signatures = new Set<string>();
    for (const [i, row] of rows.entries()) {
      if (i) {
        const signature = JSON.stringify(row);
        if (signatures.has(signature)) duplicates++;
        signatures.add(signature);
      }
      for (const cell of row) {
        if (i && !cell.trim()) blank++;
        if (i && cell !== cell.trim()) trim++;
        email += (cell.match(emails) ?? []).length;
        if (formulaLike(cell)) formulas++;
      }
    }
    summary.push(data.length + " data rows · " + headers.length + " header columns");
    if (trim) summary.push(trim + " cells have surrounding whitespace.");
    if (blank) summary.push(blank + " empty or whitespace-only cells.");
    if (duplicates) summary.push(duplicates + " exact duplicate rows.");
    if (email) warnings.push(email + " likely email addresses. Mask and review them before sharing.");
    if (formulas) warnings.push(formulas + " formula-like or control-prefixed cells. Spreadsheet exports may add a protective apostrophe.");
    if (!sameWidth(doc.table)) warnings.push("Rows have different numbers of fields. JSON export is blocked until they match the header.");
    if (headers.some(header => !header.trim()) || new Set(headers).size !== headers.length) warnings.push("JSON export needs distinct, nonblank headers.");
  } else {
    label = "JSON";
    const root = doc.root;
    let count = 0;
    const scan = (node: Json): void => {
      if (node.type === "object") for (const [key, value] of node.pairs) {
        if (sensitiveKey(key)) count++;
        else scan(value);
      }
      if (node.type === "array") for (const value of node.items) scan(value);
      if (node.type === "string") replaceCredentialPatterns(node.value, () => { count++; return masked; });
    };
    scan(root);
    summary.push(root.type === "array" ? root.items.length + " top-level items" : root.type === "object" ? root.pairs.length + " top-level fields" : "A single JSON value");
    if (count) warnings.push(count + " likely credential fields or token matches. Mask and review them before sharing.");
  }
  return { kind: doc.kind, label, summary, details: summary, warnings };
}

function tableToJson(table: Table): Json {
  const [headers, ...data] = table.rows;
  if (headers.some(header => !header.trim()) || new Set(headers).size !== headers.length) throw new Error("JSON export requires unique, nonblank column names.");
  if (!sameWidth(table)) throw new Error("JSON export requires every record to match the header's field count.");
  if (!data.length) throw new Error("A header-only table cannot be converted without discarding the column names.");
  return {
    type: "array",
    items: data.map(row => ({
      type: "object",
      pairs: row.map((field, i) => [headers[i], { type: "string", value: field }]),
    })),
  };
}

function jsonToTable(root: Json): Table {
  const records = root.type === "array" ? root.items : [root];
  if (!records.length || records.length > MAX_ROWS) throw new Error("CSV conversion requires 1 to " + MAX_ROWS + " flat JSON records.");
  const keys = new Set<string>();
  const recordsByKey = records.map(record => {
    if (record.type !== "object") throw new Error("CSV export requires a flat JSON object or an array of flat objects.");
    const pairs = new Map<string, string>();
    for (const [key, value] of record.pairs) {
      if (!key.trim()) throw new Error("CSV export requires nonblank field names.");
      if (value.type === "object" || value.type === "array") throw new Error("CSV export does not flatten nested arrays or objects. Edit them first.");
      keys.add(key);
      if (keys.size > MAX_COLUMNS) throw new Error("The resulting CSV would have too many columns.");
      pairs.set(key, value.type === "string" ? value.value : value.raw === "null" ? "" : value.raw);
    }
    return pairs;
  });
  if (!keys.size) throw new Error("CSV export needs at least one named field.");
  if (keys.size * (records.length + 1) > MAX_CELLS) throw new Error("The resulting CSV would have too many cells.");
  const headers = [...keys];
  return { delimiter: ",", rows: [headers, ...recordsByKey.map(record => headers.map(key => record.get(key) ?? ""))] };
}

function sortJson(node: Json): void {
  if (node.type === "array") node.items.forEach(sortJson);
  if (node.type === "object") {
    node.pairs.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
    node.pairs.forEach(([, value]) => sortJson(value));
  }
}

function maskCredentials(node: Json): number {
  let edits = 0;
  if (node.type === "object") {
    for (const pair of node.pairs) {
      if (sensitiveKey(pair[0])) {
        if (pair[1].type === "string" && pair[1].value === masked) continue;
        pair[1] = { type: "string", value: masked };
        edits++;
      } else edits += maskCredentials(pair[1]);
    }
  }
  if (node.type === "array") for (const item of node.items) edits += maskCredentials(item);
  if (node.type === "string") node.value = replaceCredentialPatterns(node.value, () => { edits++; return masked; });
  return edits;
}

function writer() {
  let total = 0;
  let batch = "";
  const blocks: string[] = [];
  return {
    push(value: string) {
      total += value.length;
      if (total > OUTPUT_SIZE) throw new Error("This result exceeds the workbench output limit. Split the input or use fewer steps.");
      batch += value;
      if (batch.length >= 16_384) { blocks.push(batch); batch = ""; }
    },
    blob(type: string) {
      const blob = new Blob([...blocks, batch], { type });
      if (blob.size > OUTPUT_SIZE) throw new Error("This result exceeds the 24 MiB workbench output limit.");
      return blob;
    },
  };
}

function renderJson(root: Json, pretty: boolean): Blob {
  const out = writer();
  const indent = (depth: number) => { if (pretty) out.push("\n" + "  ".repeat(depth)); };
  function render(node: Json, depth: number) {
    if (node.type === "literal") out.push(node.raw);
    else if (node.type === "string") out.push(JSON.stringify(node.value));
    else {
      out.push(node.type === "array" ? "[" : "{");
      let foundItems = false;
      const nextItem = () => {
        if (foundItems) out.push(",");
        foundItems = true;
        indent(depth + 1);
      };
      if (node.type === "array") for (const value of node.items) {
        nextItem();
        render(value, depth + 1);
      }
      else for (const [key, value] of node.pairs) {
        nextItem();
        out.push(JSON.stringify(key));
        out.push(pretty ? ": " : ":");
        render(value, depth + 1);
      }
      if (foundItems) indent(depth);
      out.push(node.type === "array" ? "]" : "}");
    }
  }
  render(root, 0);
  if (pretty) out.push("\n");
  return out.blob("application/json;charset=utf-8");
}

export async function runData(file: File, steps: readonly DataStep[]) {
  if (!steps.length || steps.length > 20) throw new Error("Choose between 1 and 20 workbench steps.");
  let doc = await readDocument(file);
  const summary: string[] = [];
  for (const step of steps) {
    if (!dataActions[doc.kind].some(action => action.id === step.id)) {
      throw new Error("A selected step does not work with this format. Check the order of your steps.");
    }
    if (doc.kind === "csv") {
      const table = doc.table;
      let count = 0;
      switch (step.id) {
        case "csv-trim":
          for (const row of table.rows.slice(1)) for (const [i, value] of row.entries()) {
            if (value !== value.trim()) { row[i] = value.trim(); count++; }
          }
          summary.push("Trimmed " + count + " cells.");
          break;
        case "csv-deduplicate": {
          const seen = new Set<string>();
          table.rows = table.rows.filter((row, i) => {
            if (!i) return true;
            const signature = JSON.stringify(row);
            if (seen.has(signature)) { count++; return false; }
            seen.add(signature);
            return true;
          });
          summary.push("Removed " + count + " exact duplicate rows.");
          break;
        }
        case "csv-fill-blanks": {
          const replacement = step.options?.value;
          if (typeof replacement !== "string" || !replacement.trim() || replacement.length > 500 || replacement.includes("\u0000")) throw new Error("Enter a nonblank fill value (up to 500 characters, with no binary characters).");
          const fillRows = table.rows.slice(1);
          for (const row of fillRows) for (const [i, value] of row.entries()) {
            if (!value.trim()) {
              row[i] = replacement;
              if (++count * replacement.length > OUTPUT_SIZE) throw new Error("The fill value would make the result too large. Use a shorter value or split the file.");
            }
          }
          summary.push("Filled " + count + " blank cells.");
          break;
        }
        case "csv-mask-emails":
          for (const row of table.rows) for (const [i, value] of row.entries()) {
            row[i] = value.replace(emails, () => { count++; return masked; });
          }
          summary.push("Masked " + count + " email matches. Review the result before sharing.");
          break;
        case "csv-to-json":
          doc = { kind: "json", root: tableToJson(table), pretty: true };
          summary.push("Converted to JSON, preserving table cells as text.");
      }
    } else {
      switch (step.id) {
        case "json-format":
          doc.pretty = true;
          summary.push("Formatted JSON with two-space indentation.");
          break;
        case "json-minify":
          doc.pretty = false;
          summary.push("Removed optional JSON whitespace.");
          break;
        case "json-sort-keys":
          sortJson(doc.root);
          summary.push("Sorted object keys without reordering arrays.");
          break;
        case "json-mask-secrets":
          summary.push("Masked " + maskCredentials(doc.root) + " likely credentials. Review the result before sharing.");
          break;
        case "json-to-csv":
          doc = { kind: "csv", table: jsonToTable(doc.root) };
          summary.push("Converted to CSV. Missing and null values became blank cells.");
      }
    }
  }
  const stem = file.name.replace(/\.[^.]+$/, "") || "data";
  if (doc.kind === "json") return { name: stem + "-clean.json", blob: renderJson(doc.root, doc.pretty), summary };
  const { rows, delimiter } = doc.table;
  const out = writer();
  let protectedCells = 0;
  for (const [i, row] of rows.entries()) {
    if (i) out.push("\r\n");
    for (const cell of row) if (formulaLike(cell)) protectedCells++;
    out.push(encodeSpreadsheetData([row], delimiter));
  }
  if (protectedCells) summary.push("Protected formula-like cells with an apostrophe for spreadsheet export.");
  const [extension, mime] = delimiter === "\t" ? ["tsv", "text/tab-separated-values"] : ["csv", "text/csv"];
  return { name: stem + "-clean." + extension, blob: out.blob(mime + ";charset=utf-8"), summary };
}
