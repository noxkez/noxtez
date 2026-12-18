import {parseDelimitedRows,encodeCsv} from "./csv";

export const invoiceFields = ["invoice_id","customer","invoice_date","due_date","currency","amount"] as const;
export const invoiceExample = "invoice_id,customer,invoice_date,due_date,currency,amount\nINV-001,Acme,2026-01-01,2026-01-31,USD,250.00";
const dateValid=(value:string)=>{
  if(!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value))return false;
  const parsed=new Date(value+"T00:00:00Z");
  return !Number.isNaN(parsed.getTime())&&parsed.toISOString().slice(0,10)===value;
};
export function reviewInvoices(csv:string){
  if(csv.length>1_000_000)throw new Error("Use a CSV with at most 1 million characters.");
  const [header,...body]=parseDelimitedRows(csv);
  if(!header||!body.length)throw new Error("Provide a header and at least one invoice.");
  if(body.length>5000)throw new Error("Review up to 5,000 invoices per batch.");
  const headers=header.map(v=>v.trim().toLowerCase());
  if(headers.length!==invoiceFields.length||new Set(headers).size!==headers.length||invoiceFields.some(field=>!headers.includes(field)))
    throw new Error("Use exactly these columns, in any order: "+invoiceFields.join(", ")+".");
  const positions=invoiceFields.map(field=>headers.indexOf(field));
  const rows=body.map((raw,index)=>({record:index+2,raw,values:positions.map(p=>raw[p]?.trim()??""),issues:[] as string[]}));
  const IDs=new Map<string,number>();
  for(const {raw,values:[id]} of rows)if(raw.length===headers.length&&id)IDs.set(id,(IDs.get(id)??0)+1);
  for(const {raw,values:[id,customer,issued,due,currency,amount],issues} of rows){
    if(raw.length!==headers.length){
      issues.push("Expected 6 fields; check delimiters and quotes.");
      continue;
    }
    if(!id)issues.push("Add an invoice ID.");
    else if((IDs.get(id)??0)>1)issues.push("This invoice ID is duplicated. Correct the ID or remove the extra record.");
    if(!customer)issues.push("Add a customer name.");
    const issueDateValid=dateValid(issued);
    if(!issueDateValid)issues.push("Enter a valid invoice date (YYYY-MM-DD).");
    if(!dateValid(due))issues.push("Enter a valid due date (YYYY-MM-DD).");
    else if(issueDateValid&&due<issued)issues.push("Due date cannot precede the invoice date.");
    if(!/^[A-Z]{3}$/.test(currency))issues.push("Enter a three-letter uppercase currency code (e.g. USD).");
    if(!/^\d{1,12}(?:\.\d{1,4})?$/.test(amount)||!/[1-9]/.test(amount))issues.push("Enter a positive amount with up to 12 integer digits and 4 decimals, without grouping separators.");
  }
  const ready=rows.filter(row=>!row.issues.length), exceptions=rows.filter(row=>row.issues.length);
  return {
    ready,exceptions,
    readyCsv:encodeCsv([[...invoiceFields],...ready.map(row=>row.values)]),
    exceptionsCsv:encodeCsv([["csv_record","invoice_id","issues"],...exceptions.map(row=>[row.record,row.values[0],row.issues.join(" ")])]),
  };
}
