import {parseDelimitedRows} from "./csv";
import {invoiceFields} from "./invoice-review";
export type OCRFields=Record<(typeof invoiceFields)[number],string>;
// Only explicit labels are considered; conflicting values are left for manual entry.
export function invoiceCandidates(text:string):OCRFields{
  const lines=text.split(/\r?\n/u).map(line=>line.trim());
  const field=(label:RegExp)=>{
    const values=new Set(lines.flatMap(line=>{const match=line.match(label);return match?.[1]?.trim()?[match[1].trim()]:[];}));
    return values.size===1?[...values][0]:"";
  };
  const iso=(s:string)=>/^\d{4}-\d{2}-\d{2}$/u.test(s)?s:"";
  const total=field(/^(?:amount due|invoice total|grand total|total due)\s*[:#]?\s+((?:[A-Z]{3}\s+)?[0-9]+(?:\.[0-9]{1,4})?(?:\s+[A-Z]{3})?)$/iu);
  const totalParts=/^(?:([A-Z]{3})\s+)?(\d+(?:\.\d{1,4})?)(?:\s+([A-Z]{3}))?$/u.exec(total);
  const explicit=field(/^currency\s*:\s*([A-Z]{3})$/u);
  const codes=new Set([explicit,totalParts?.[1],totalParts?.[3]].filter(Boolean));
  return {
    invoice_id:field(/^invoice\s*(?:number|no\.?|id|#)\s*[:#]?\s*([\p{L}\p{N}][\p{L}\p{N}/_.-]{0,79})$/iu),
    customer:field(/^(?:bill to|customer)\s*:\s*(.{1,180})$/iu),
    invoice_date:iso(field(/^(?:invoice date|issued on)\s*[:]?\s*(.+)$/iu)),
    due_date:iso(field(/^(?:due date|payment due)\s*[:]?\s*(.+)$/iu)),
    currency:codes.size===1?([...(codes as Set<string>)][0]):"",
    amount:totalParts?.[2]??"",
  };
}
export function appendInvoiceDraft(csv:string,fields:OCRFields){
  const existing=csv.trim()?csv:invoiceFields.join(",");
  const header=parseDelimitedRows(existing)[0]?.map(value=>value.trim().toLowerCase());
  if(!header||header.length!==invoiceFields.length||new Set(header).size!==header.length||!invoiceFields.every(field=>header.includes(field)))throw Error("Correct the invoice CSV header before adding this row.");
  const row=header.map(field=>'"'+fields[field as keyof OCRFields].replaceAll('"','""')+'"').join(",");
  return existing+(/[\r\n]$/u.test(existing)?"":"\n")+row;
}
