import {parseCsv,type CsvDelimiter} from "./csv";

type Table = ReturnType<typeof parseCsv>;
type Source = {name:string; text:string};
export type CsvPart = {name:string; label:string; rows:number; text:string};
export const CSV_BATCH_FILE_BYTES = 4_000_000;
export const CSV_BATCH_TOTAL_BYTES = 8_000_000;
export const CSV_BATCH_FILES = 12;
const MAX_ROWS = 100_000;
const MAX_COLUMNS = 256;
const MAX_CELLS = 1_000_000;
const MAX_PARTS = 100;
const MAX_OUTPUT_BYTES = 16_000_000;

function guardTable(columns:number,rows:number) {
  if (columns > MAX_COLUMNS || rows > MAX_ROWS || columns * rows > MAX_CELLS) {
    throw new Error("Use up to 256 columns, 100,000 rows, and 1 million cells per result.");
  }
}

function parseInput(source:Source, delimiter:CsvDelimiter):Table {
  try {
    const table = parseCsv(source.text,delimiter);
    guardTable(table.headers.length,table.data.length);
    return table;
  } catch (error) {
    throw new Error(source.name+": "+(error instanceof Error ? error.message : "Invalid CSV."));
  }
}

function encodeField(cell:string, delimiter:CsvDelimiter, safe:boolean) {
  // A literal signed number is not an executable expression. Other formula-like values
  // are neutralized when spreadsheet-safe export is on, including leading controls.
  if (safe && (/^[\t\r\n]/u.test(cell) || (/^[\s\u0000-\u001f]*[=+@-]/u.test(cell) && !/^[+-](?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/iu.test(cell)))) {
    cell = "'" + cell;
  }
  return cell.includes(delimiter) || /["\r\n]/u.test(cell) ? '"' + cell.replaceAll('"','""') + '"' : cell;
}

function outputWriter(delimiter:CsvDelimiter,safe:boolean) {
  const encoder = new TextEncoder();
  let total = 0;
  return (name:string,label:string,headers:string[],data:string[][]):CsvPart => {
    const text = [headers,...data].map(row => row.length === 1 && row[0] === "" ? '""' : row.map(value => encodeField(value,delimiter,safe)).join(delimiter)).join("\r\n");
    total += encoder.encode(text).length;
    if (total > MAX_OUTPUT_BYTES) throw new Error("The output exceeds 16 MB. Use fewer rows, columns, or splits.");
    return {name,label,rows:data.length,text};
  };
}

function filenameStem(name:string) {
  return name.replace(/\.[^.]+$/u,"").replace(/[^\p{L}\p{N}_.-]+/gu,"-").replace(/^[.-]+|[.-]+$/gu,"").slice(0,70) || "table";
}

export function csvSplitColumns(source:Source,delimiter:CsvDelimiter) {
  return parseInput(source,delimiter).headers;
}

export function splitCsvFile(source:Source, mode:{by:"rows"; size:number}|{by:"column"; column:string}, delimiter:CsvDelimiter=",",safe=true) {
  const {headers,data} = parseInput(source,delimiter);
  const write = outputWriter(delimiter,safe);
  const stem = filenameStem(source.name);
  const parts:CsvPart[] = [];
  if (!data.length) throw new Error("This CSV has a header but no rows to split.");
  if (mode.by === "rows") {
    if (!Number.isSafeInteger(mode.size) || mode.size < 1 || mode.size > MAX_ROWS) throw new Error("Enter a whole number from 1 to 100,000.");
    if (Math.ceil(data.length / mode.size) > MAX_PARTS) throw new Error("Choose more rows per file. The limit is 100 output files.");
    for (let start=0;start<data.length;start+=mode.size) {
      const end = Math.min(start+mode.size,data.length);
      parts.push(write(stem+"-part-"+String(parts.length+1).padStart(3,"0")+".csv","Rows "+(start+1)+"–"+end,headers,data.slice(start,end)));
    }
  } else {
    const column = headers.indexOf(mode.column);
    if (column < 0) throw new Error("Choose a column in the CSV.");
    const groups = new Map<string,string[][]>();
    for (const row of data) {
      const key = row[column];
      const group = groups.get(key);
      if (group) group.push(row);
      else {
        if (groups.size === MAX_PARTS) throw new Error("There are over 100 distinct values in this column. Choose another column or split by row count.");
        groups.set(key,[row]);
      }
    }
    for (const [value,rows] of groups) {
      const index = String(parts.length+1).padStart(3,"0");
      const valueName = value.trim() ? filenameStem(value) : "blank";
      const label = !value ? "(Empty)" : /^\s+$/u.test(value) ? "(Whitespace only)" : value.length > 90 ? value.slice(0,90)+"…" : value;
      parts.push(write(stem+"-group-"+index+"-"+valueName+".csv",label,headers,rows));
    }
  }
  return parts;
}

export function appendCsvFiles(sources:Source[], mode:"match"|"union", delimiter:CsvDelimiter=",",safe=true) {
  if (sources.length < 2 || sources.length > CSV_BATCH_FILES) throw new Error("Choose 2 to "+CSV_BATCH_FILES+" CSV files to append.");
  const tables = sources.map(source => parseInput(source,delimiter));
  const headers = mode === "match" ? tables[0].headers : [...new Set(tables.flatMap(table => table.headers))];
  const rows = tables.reduce((count,table)=>count+table.data.length,0);
  guardTable(headers.length,rows);
  const data:string[][] = [];
  for (const [index,table] of tables.entries()) {
    const positions = new Map(table.headers.map((header,position)=>[header,position]));
    const indices = headers.map(header=>positions.get(header));
    if (mode === "match" && (indices.some(position=>position === undefined) || table.headers.length !== headers.length)) {
      throw new Error(sources[index].name+" does not have the same headers as the first file. Correct the headers or choose Keep all columns.");
    }
    for (const row of table.data) data.push(indices.map(position=>position === undefined ? "" : row[position]));
  }
  return outputWriter(delimiter,safe)("appended.csv","Appended CSV",headers,data);
}
