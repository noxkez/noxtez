import {invoiceCurrencies,invoiceDateValid,type InvoiceDetails,type InvoiceItem} from "./invoice-maker";

export const MAX_INVOICE_DRAFT_BYTES=512_000;
export const invoiceDetailLimits:Record<keyof InvoiceDetails,number>={
 sender:180,senderAddress:500,senderContact:180,senderTax:180,
 customer:180,customerId:180,customerAddress:500,customerContact:180,customerTax:180,shipping:500,
 number:180,issued:10,due:10,po:180,supplyDate:10,supplyPlace:180,currency:3,taxLabel:180,terms:2000,notes:2000,
};
export const invoiceItemLimits:Record<keyof InvoiceItem,number>={
 description:400,code:70,quantity:20,unit:70,rate:20,discount:20,tax:20,
};
export type InvoiceDraft={format:"noxtez-invoice-draft";schemaVersion:2;details:InvoiceDetails;items:InvoiceItem[]};
function record(value:unknown):Record<string,unknown>{
 if(!value||typeof value!=="object"||Array.isArray(value))throw Error("This file does not contain a Noxtez invoice draft.");
 return value as Record<string,unknown>;
}
function readFields<K extends string>(input:unknown,limits:Record<K,number>,label:string){
 const value=record(input),keys=Object.keys(limits) as K[];
 if(Object.keys(value).length!==keys.length)throw Error(label+" has missing or unknown fields.");
 // Copy only known scalar fields; never merge arbitrary parsed keys into invoice state.
 return Object.fromEntries(keys.map(key=>{
  const field=value[key];
  if(!Object.hasOwn(value,key)||typeof field!=="string"||field.length>limits[key])throw Error(label+" has an invalid or too long "+key+" field.");
  return [key,field];
 })) as Record<K,string>;
}

export function createInvoiceDraft(rawDetails:unknown,rawItems:unknown):InvoiceDraft{
 const details=readFields(rawDetails,invoiceDetailLimits,"Invoice details");
 if(!invoiceCurrencies.some(code=>code===details.currency))throw Error("This draft uses an unsupported currency.");
 for(const key of ["issued","due","supplyDate"] as const)if(details[key]&&!invoiceDateValid(details[key]))throw Error("The draft contains an invalid date.");
 if(!Array.isArray(rawItems)||rawItems.length<1||rawItems.length>50)throw Error("The draft must contain 1–50 invoice items.");
 const items=rawItems.map((item,index)=>readFields(item,invoiceItemLimits,"Item "+(index+1)));
 // Incomplete entries are intentional drafts. Financial validation happens on preview/export.
 return {format:"noxtez-invoice-draft",schemaVersion:2,details,items};
}
export function parseInvoiceDraft(text:string):InvoiceDraft{
 if(text.length>MAX_INVOICE_DRAFT_BYTES)throw Error("Invoice drafts must be under 512 KB.");
 let decoded:unknown;
 try{decoded=JSON.parse(text.replace(/^\uFEFF/u,""));}catch{throw Error("Open a valid Noxtez invoice JSON file.");}
 const input=record(decoded);
 const legacy=input.schemaVersion===1;
 const current=input.schemaVersion===2&&input.format==="noxtez-invoice-draft";
 if(!legacy&&!current)throw Error("This invoice draft version is not supported.");
 const allowed=new Set(legacy?["schemaVersion","details","items","amountDue"]:["format","schemaVersion","details","items"]);
 if(Object.keys(input).some(key=>!allowed.has(key)))throw Error("This invoice draft has unexpected fields.");
 // The amountDue in a v1 data export is a display snapshot, not an authoritative calculation.
 return createInvoiceDraft(input.details,input.items);
}
export async function openInvoiceDraft(file:Pick<Blob,"size"|"arrayBuffer">){
 if(!file.size||file.size>MAX_INVOICE_DRAFT_BYTES)throw Error("Choose a nonempty invoice JSON file up to 512 KB.");
 let raw:string;
 try{raw=new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());}
 catch{throw Error("Choose a readable UTF-8 invoice JSON file.");}
 return parseInvoiceDraft(raw);
}
