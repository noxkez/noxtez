export const invoiceCurrencies=["USD","INR","EUR","GBP","CAD","AUD","JPY","AED","SGD","CNY","KWD","CHF","NZD","ZAR","BRL","MXN","SEK","NOK","KRW"] as const;
export type InvoiceItem={description:string,code:string,quantity:string,unit:string,rate:string,discount:string,tax:string};
export const blankInvoiceItem=():InvoiceItem=>({description:"",code:"",quantity:"1",unit:"",rate:"",discount:"0",tax:"0"});
function decimal(input:string, scale:number,label:string, max=999999999n){
 const value=input.trim();
 if(!(new RegExp("^\\d{1,9}"+(scale?"(?:\\.\\d{1,"+scale+"})?":"")+"$")).test(value))
  throw Error(label+": enter a positive or zero decimal with up to "+scale+" decimal places.");
 const [integer,fraction=""]=value.split(".");
 if(BigInt(integer)>max)throw Error(label+" exceeds the allowed limit.");
 return BigInt(integer+fraction.padEnd(scale,"0"));
}
// Values are non-negative. Round halves upward once per line, in minor units.
const round=(n:bigint,d:bigint)=>(n+d/2n)/d;
export function invoiceTotals(items:InvoiceItem[],currency:string){
 if(!invoiceCurrencies.some(code=>currency===code))throw Error("Choose a supported invoice currency.");
 if(!items.length||items.length>50)throw Error("Enter 1–50 invoice items.");
 const digits=new Intl.NumberFormat("en",{style:"currency",currency}).resolvedOptions().maximumFractionDigits ?? 2;
 const money=(minor:bigint)=>{
  const value=minor.toString().padStart(digits+1,"0");
  return digits?value.slice(0,-digits)+"."+value.slice(-digits):value;
 };
 const taxGroups=new Map<bigint,{rateMinor:bigint;net:bigint;tax:bigint}>();
 const lines=items.map((item,index)=>{
  const prefix="Item "+(index+1)+" ";
  if(!item.description.trim())throw Error(prefix+"needs a description.");
  const qty=decimal(item.quantity,3,prefix+"quantity",999999n);
  if(qty===0n)throw Error(prefix+"quantity must be greater than zero.");
  const rate=decimal(item.rate,digits,prefix+"rate");
  const discountPct=decimal(item.discount||"0",2,prefix+"discount",100n);
  const taxPct=decimal(item.tax||"0",2,prefix+"tax",100n);
  if(discountPct>10000n||taxPct>10000n)throw Error(prefix+"discount and tax cannot exceed 100%.");
  const subtotal=round(qty*rate,1000n), discount=round(subtotal*discountPct,10000n);
  const net=subtotal-discount, tax=round(net*taxPct,10000n);
  const group=taxGroups.get(taxPct)??{rateMinor:taxPct,net:0n,tax:0n};
  // Sum rounded line values, not tax recalculated on the group net.
  group.net+=net;group.tax+=tax;taxGroups.set(taxPct,group);
  return {subtotal,discount,net,tax,total:net+tax};
 });
 const sum=(field:keyof typeof lines[number])=>lines.reduce((value,line)=>value+line[field],0n);
 const taxGroupsByRate=Array.from(taxGroups.values()).sort((a,b)=>Number(a.rateMinor-b.rateMinor)).map(group=>{
  const rate=group.rateMinor.toString().padStart(3,"0");
  const fraction=rate.slice(-2).replace(/0+$/u,"");
  return {rate:rate.slice(0,-2)+(fraction?"."+fraction:""),net:group.net,tax:group.tax};
 });
 return {lines,money,subtotal:sum("subtotal"),discount:sum("discount"),net:sum("net"),tax:sum("tax"),total:sum("total"),digits,taxGroups:taxGroupsByRate};
}
export function invoiceDateValid(value:string){
 if(!/^[1-9]\d{3}-\d{2}-\d{2}$/u.test(value))return false;
 const date=new Date(value+"T00:00:00Z");
 return Number.isFinite(date.valueOf())&&date.toISOString().slice(0,10)===value;
}
export type InvoiceDetails=Record<"sender"|"senderAddress"|"senderContact"|"senderTax"|"customer"|"customerId"|"customerAddress"|"customerContact"|"customerTax"|"shipping"|"number"|"issued"|"due"|"po"|"supplyDate"|"supplyPlace"|"currency"|"taxLabel"|"terms"|"notes",string>;
export function validateInvoice(details:InvoiceDetails,items:InvoiceItem[]){
 if(!details.sender.trim()||!details.customer.trim()||!details.number.trim())throw Error("Enter the sender, customer and invoice number.");
 if(!invoiceDateValid(details.issued))throw Error("Enter a valid invoice date.");
 if(details.due&&(!invoiceDateValid(details.due)||details.due<details.issued))throw Error("Due date must be on or after the invoice date.");
 if(details.supplyDate&&!invoiceDateValid(details.supplyDate))throw Error("Enter a valid supply date.");
 return invoiceTotals(items,details.currency);
}
