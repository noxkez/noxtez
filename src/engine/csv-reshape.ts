import {encodeCsv,parseCsv} from "./csv";

type Table = ReturnType<typeof parseCsv>;
export const maxReshapeBytes = 1_000_000;
const cellLimit = 200_000;
const maxPivotColumns = 120;
const scale = 1_000_000_000_000n;
function guard(rows: number, columns: number) {
  if (rows * columns > cellLimit) throw Error("The result would exceed 200,000 cells. Choose fewer columns or a smaller CSV.");
}
function index(table: Table, value: number) {
  if (!Number.isInteger(value) || value < 0 || value >= table.headers.length) throw Error("Choose a column from this CSV.");
}
function decimal(value: string, row: number) {
  const match = /^([+-]?)(?:(\d{1,24})(?:\.(\d{0,12}))?|\.(\d{1,12}))$/.exec(value.trim());
  if (!match) throw Error("Record "+row+" needs a plain decimal value with up to 12 decimal places. Remove currency symbols or select Count rows.");
  const fraction = (match[3] ?? match[4] ?? "").padEnd(12, "0");
  return (match[1] === "-" ? -1n : 1n) * (BigInt(match[2] ?? "0") * scale + BigInt(fraction));
}
function display(value: bigint) {
  const magnitude=value<0n?-value:value;
  const fraction=(magnitude%scale).toString().padStart(12,"0").replace(/0+$/,"");
  return (value<0n?"-":"")+(magnitude/scale)+(fraction?"."+fraction:"");
}
function freeHeader(header: string, taken: Set<string>) {
  let label=header;
  for(let i=2;taken.has(label);i++)label=header+" ("+i+")";
  taken.add(label);
  return label;
}
export function pivotCsv(table:Table, group:number, column:number, measure?:number):Table {
  index(table,group);index(table,column);
  if(measure!==undefined)index(table,measure);
  if(new Set([group,column,...(measure===undefined?[]:[measure])]).size!==(measure===undefined?2:3))
    throw Error("Choose different columns for row groups, new columns, and values.");
  const groups=new Map<string,Map<string,bigint>>();
  const columns=new Set<string>();
  for(const [i,row] of table.data.entries()){
    const key=row[group], header=row[column];
    columns.add(header);
    if(columns.size>maxPivotColumns)throw Error("Pivot supports up to 120 distinct column values.");
    const totals=groups.get(key)??new Map<string,bigint>();
    const amount=measure===undefined?1n:decimal(row[measure],i+2);
    totals.set(header,(totals.get(header)??0n)+amount);
    groups.set(key,totals);
  }
  guard(groups.size,columns.size+1);
  const taken=new Set([table.headers[group]]);
  const headers=[table.headers[group],...Array.from(columns, value=>freeHeader(value===""?"(blank)":value.trim()===""?"(whitespace only)":value,taken))];
  const data=Array.from(groups,([key,totals])=>[key,...Array.from(columns, value=>{
    const amount=totals.get(value);
    return amount===undefined?"":measure===undefined?amount.toString():display(amount);
  })]);
  return {headers,data};
}
export function unpivotCsv(table:Table, measures:number[]):Table {
  if(!measures.length)throw Error("Choose at least one column to unpivot.");
  measures.forEach(value=>index(table,value));
  const selected=new Set(measures);
  const ids=table.headers.map((_,i)=>i).filter(i=>!selected.has(i));
  const ordered=table.headers.map((_,i)=>i).filter(i=>selected.has(i));
  guard(table.data.length*ordered.length,ids.length+2);
  const headers=ids.map(i=>table.headers[i]), taken=new Set(headers);
  headers.push(freeHeader("Column",taken),freeHeader("Value",taken));
  const data=table.data.flatMap(row=>ordered.map(i=>[...ids.map(j=>row[j]),table.headers[i],row[i]]));
  return {headers,data};
}

export function encodeReshapedCsv(table:Table, numericPivot:boolean) {
  // Generated aggregates are trusted decimal strings. Preserve their precision
  // and sign without disabling formula protection for any source text.
  return encodeCsv([table.headers,...table.data.map(row=>row.map((cell,i)=>
    numericPivot && i>0 && /^-?\d+(?:\.\d+)?$/.test(cell) ? {toString:()=>cell} : cell))]);
}
