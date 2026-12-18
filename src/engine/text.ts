import { encodeCsv, encodeSpreadsheetData, parseCsv } from "./csv";
import { formatNumber, numeric, type ToolRequest, type ToolOutput } from "./types";

const toBase64 = (bytes: Uint8Array) => {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 8192) binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  return btoa(binary);
};
const hex = (bytes: Uint8Array) => Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
function randomIndex(size: number) {
  const byte = new Uint8Array(1);
  const threshold = Math.floor(256 / size) * size;
  do { crypto.getRandomValues(byte); } while (byte[0] >= threshold);
  return byte[0] % size;
}

function jsonFormat(source: string, spaces: number) {
  JSON.parse(source);
  const tokens = source.match(/"(?:\\[\s\S]|[^"\\])*"|[{}\[\],:]|[^\s{}\[\],:"]+/gu) ?? [];
  if (!spaces) return tokens.join("");
  let depth = 0;
  let result = "";
  const newline = () => "\n" + " ".repeat(depth * spaces);
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index], prior = tokens[index - 1], next = tokens[index + 1];
    if (token === "[" || token === "{") {
      depth++;
      if (depth > 128) throw new Error("Nested JSON is limited to 128 levels when formatting.");
      result += token + (next === "]" || next === "}" ? "" : newline());
    } else if (token === "]" || token === "}") {
      depth--;
      result += (prior === "[" || prior === "{" ? "" : newline()) + token;
    } else if (token === ",") result += token + newline();
    else if (token === ":") result += ": ";
    else result += token;
    if (result.length > 5_000_000) throw new Error("The formatted JSON exceeds the output limit.");
  }
  return result;
}

function jsonToCsv(source: string) {
  const parsed: unknown = JSON.parse(source);
  if (!Array.isArray(parsed) || !parsed.length || parsed.some(row => !row || typeof row !== "object" || Array.isArray(row))) {
    throw new Error("Provide a nonempty array of JSON objects.");
  }
  const keys = [...new Set(parsed.flatMap(row => Object.keys(row)))];
  if (!keys.length || keys.some(key => !key.trim()) || keys.length * parsed.length > 150_000) throw new Error("Provide named columns and keep the output below 150,000 cells.");
  const values = parsed.map(row => keys.map(key => {
    if (!Object.hasOwn(row,key)) return "";
    const value: unknown = row[key];
    if (value === null || typeof value === "string" || typeof value === "boolean") return value;
    if (typeof value === "number" && Number.isFinite(value) && (!Number.isInteger(value) || Number.isSafeInteger(value))) return value;
    throw new Error("Use flat objects with strings, booleans, nulls and numbers in JavaScript’s safe range.");
  }));
  return encodeCsv([keys, ...values]);
}

export async function runText({ id, text, values, files }: ToolRequest): Promise<ToolOutput> {
  const enc = new TextEncoder();
  const v = (key: string, min?: number, max?: number, integer = false) => numeric(values[key], key.charAt(0).toUpperCase() + key.slice(1), min, max, integer);
  switch (id) {
    case "json-format": return { text: jsonFormat(text, values.spaces === "4" ? 4 : 2) };
    case "json-minify": return { text: jsonFormat(text, 0) };
    case "csv-to-json": {
      const { headers, data } = parseCsv(text);
      if (data.length * headers.join("").length > 3_000_000) throw new Error("The JSON output would be too large.");
      return { text: JSON.stringify(data.map(row => Object.fromEntries(headers.map((header,index) => [header,row[index]]))), null, 2) };
    }
    case "json-to-csv": return { text: jsonToCsv(text) };
    case "csv-dedupe": {
      const { headers, data } = parseCsv(text);
      const seen = new Set<string>();
      return { text: encodeSpreadsheetData([headers, ...data.filter(row => {
        const key = JSON.stringify(row);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })]) };
    }
    case "csv-summary": {
      const { headers, data } = parseCsv(text);
      const rows = headers.map((column,index) => {
        const blank = data.filter(row => !row[index].trim()).length;
        return { Column: column, Rows: data.length, Blank: blank, Filled: data.length - blank };
      });
      return { rows, text: JSON.stringify(rows,null,2) };
    }
    case "word-count": {
      let words = 0, sentences = 0;
      for (const segment of new Intl.Segmenter(undefined,{ granularity:"word" }).segment(text)) if (segment.isWordLike) words++;
      for (const segment of new Intl.Segmenter(undefined,{ granularity:"sentence" }).segment(text)) if (/[\p{L}\p{N}]/u.test(segment.segment)) sentences++;
      return { text: "", rows: [
        { Metric: "Words", Value: words }, { Metric: "Characters", Value: [...text].length }, { Metric: "Sentences", Value: sentences },
        { Metric: "Paragraphs", Value: text.trim() ? text.trim().split(/\r?\n[ \t]*\r?\n(?:[ \t]*\r?\n)*/).length : 0 },
        { Metric: "Reading time", Value: formatNumber(words / 200, 1) + " min" }
      ] };
    }
    case "text-case": return { text: values.mode === "Lowercase" ? text.toLowerCase() : text.toUpperCase() };
    case "text-lines": return { text: [...new Set(text.split(/\r\n|\r|\n/))].join("\n") };
    case "slug": {
      const slug = text.normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
      if (!slug) throw new Error("Enter a title containing Latin letters or digits.");
      return { text: slug };
    }
    case "base64": {
      if (values.mode !== "Decode") return { text: toBase64(enc.encode(text)) };
      try { return { text: new TextDecoder("utf-8",{ fatal:true }).decode(Uint8Array.from(atob(text), character => character.charCodeAt(0))) }; }
      catch { throw new Error("Enter valid standard Base64 that represents UTF-8 text."); }
    }
    case "url-codec": {
      try { return { text: values.mode === "Decode" ? decodeURIComponent(text) : encodeURIComponent(text) }; }
      catch { throw new Error("The URL component contains an invalid escape sequence."); }
    }
    case "uuid": return { text: Array.from({ length: v("count",1,50,true) },() => crypto.randomUUID()).join("\n") };
    case "timestamp": {
      if (values.mode === "ISO to seconds") {
        const match = text.trim().match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,3}))?Z$/u);
        const date = new Date(text.trim());
        if (!match || !Number.isFinite(+date) || date.toISOString().slice(0,19) !== match[1]) throw new Error("Enter a valid ISO datetime in UTC ending in Z.");
        return { text: String(+date / 1000) };
      }
      return { text: new Date(numeric(text,"Epoch seconds",-8.64e12,8.64e12,true) * 1000).toISOString() };
    }
    case "hash":
    case "checksum": {
      const bytes = id === "hash" ? enc.encode(text) : await files[0].arrayBuffer();
      const digest = await crypto.subtle.digest(values.algorithm === "SHA-512" ? "SHA-512" : "SHA-256",bytes);
      return { text: hex(new Uint8Array(digest)) };
    }
    case "random-token": {
      const bytes = crypto.getRandomValues(new Uint8Array(v("bytes",16,128,true)));
      return { text: values.encoding === "Base64url" ? toBase64(bytes).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"") : hex(bytes) };
    }
    case "password": {
      const letters = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
      const alphabet = letters + (values.alphabet === "Letters only" ? "" : "0123456789" + (values.alphabet === "Letters & digits" ? "" : "!@#$%^&*()-_=+[]{}?"));
      return { text: Array.from({ length: v("length",12,128,true) },() => alphabet[randomIndex(alphabet.length)]).join("") };
    }
    case "profit-margin": {
      const revenue = v("revenue",0.01), cost = v("cost",0), profit = revenue - cost;
      return { rows: [
        { Metric: "Gross profit", Value: formatNumber(profit) },
        { Metric: "Profit margin", Value: formatNumber(profit / revenue * 100) + "%" },
        { Metric: "Markup", Value: cost ? formatNumber(profit / cost * 100) + "%" : "Undefined" }
      ] };
    }
    case "break-even": {
      const fixed = v("fixed",0), price = v("price",0), variable = v("variable",0);
      if (price <= variable) throw new Error("Price per unit must exceed variable cost.");
      const rawUnits = fixed / (price - variable);
      const units = Math.abs(rawUnits - Math.round(rawUnits)) <= Number.EPSILON * Math.max(1, rawUnits) * 4 ? Math.round(rawUnits) : Math.ceil(rawUnits);
      if (!Number.isSafeInteger(units)) throw new Error("The result exceeds the supported unit count.");
      return { rows: [{ Metric: "Break-even units", Value: units }, { Metric: "Revenue at break-even units", Value: formatNumber(units * price) }] };
    }
    case "discount": {
      const price = v("price",0), savings = price * v("rate",0,100) / 100;
      return { rows: [{ Metric: "Savings", Value: formatNumber(savings) }, { Metric: "Final price", Value: formatNumber(price - savings) }] };
    }
    case "loan-emi": {
      const principal = v("principal",0.01), rate = v("rate",0,100) / 1200, months = v("months",1,1200,true);
      const payment = rate ? principal * rate / -Math.expm1(-months * Math.log1p(rate)) : principal / months;
      return { rows: [
        { Metric: "Monthly estimate", Value: formatNumber(payment) }, { Metric: "Total payments", Value: formatNumber(payment * months) },
        { Metric: "Total interest", Value: formatNumber(payment * months - principal) }
      ] };
    }
    case "percentage": {
      const a = v("a"), b = v("b");
      if (values.mode === "Part as percent" && b === 0) throw new Error("The whole must be nonzero.");
      return { text: values.mode === "Part as percent" ? formatNumber(a / b * 100, 4) + "%" : formatNumber(a * b / 100, 4) };
    }
    case "unit-convert": {
      const meters = new Map(Object.entries({ Kilometers:1000, Meters:1, Centimeters:0.01, Miles:1609.344, Feet:0.3048, Inches:0.0254 }));
      const from = meters.get(values.from), to = meters.get(values.to);
      if (!from || !to) throw new Error("Choose two valid length units.");
      return { text: formatNumber(v("value") * from / to, 8) + " " + values.to.toLowerCase() };
    }
    default: throw new Error("This operation is unavailable.");
  }
}

