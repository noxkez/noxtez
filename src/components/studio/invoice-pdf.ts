import {validateInvoice,type InvoiceDetails,type InvoiceItem} from "@/engine/invoice-maker";

export function invoiceDocument(details:InvoiceDetails,items:InvoiceItem[]){
 const result=validateInvoice(details,items);
 const {money}=result;
 const value=(label:string,data:string)=>data.trim()?label+": "+data.trim():"";
 const blocks=[
  {title:"Invoice "+details.number,text:[value("Issue date",details.issued),value("Due date",details.due),value("Purchase order",details.po),value("Supply or delivery date",details.supplyDate),value("Place of supply",details.supplyPlace),value("Currency",details.currency)]},
  {title:"From",text:[details.sender,details.senderAddress,value("Contact",details.senderContact),value("Tax ID",details.senderTax)]},
  {title:"Bill to",text:[details.customer,details.customerAddress,value("Customer/account number",details.customerId),value("Contact",details.customerContact),value("Tax ID",details.customerTax)]},
  ...(details.shipping.trim()?[{title:"Ship to",text:[details.shipping]}]:[]),
  ...items.map((item,i)=>({title:(i+1)+". "+item.description,text:[
     value("SKU / HSN / SAC",item.code),
     "Quantity: "+item.quantity+(item.unit?" "+item.unit:"")+" · Unit rate: "+item.rate+" "+details.currency,
     "Subtotal: "+money(result.lines[i].subtotal)+" · Discount ("+(item.discount||"0")+"%): "+money(result.lines[i].discount),
     (details.taxLabel||"Tax")+" ("+(item.tax||"0")+"%): "+money(result.lines[i].tax)+" · Line total: "+money(result.lines[i].total),
  ]})),
  {title:"Tax by rate ("+details.currency+")",text:result.taxGroups.map(group=>group.rate+"% · Net amount: "+money(group.net)+" · "+(details.taxLabel||"Tax")+": "+money(group.tax))},
  {title:"Totals ("+details.currency+")",text:["Subtotal: "+money(result.subtotal),"Discounts: "+money(result.discount),"Taxable total: "+money(result.net),(details.taxLabel||"Tax")+": "+money(result.tax),"Amount due: "+money(result.total)]},
  ...(details.terms.trim()?[{title:"Payment terms",text:[details.terms]}]:[]),
  ...(details.notes.trim()?[{title:"Notes",text:[details.notes]}]:[]),
 ];
 return blocks.map(block=>({...block,text:block.text.filter(line=>line.trim())}));
}

// Browser fonts preserve supported international scripts without downloading a font.
export async function makeInvoicePdf(details:InvoiceDetails,items:InvoiceItem[]){
 const blocks=invoiceDocument(details,items);
 const {jsPDF}=await import("jspdf");
 const doc=new jsPDF({compress:true});
 const canvas=document.createElement("canvas");
 canvas.width=1050;canvas.height=1485;
 const context=canvas.getContext("2d");
 if(!context)throw Error("This browser cannot render an invoice PDF.");
 const left=64,right=986, bottom=1395;
 let y=76,page=0;
 function start(){
  context!.fillStyle="#fff";context!.fillRect(0,0,1050,1485);
  context!.fillStyle="#302855";context!.fillRect(left,45,right-left,5);
  y=82;
 }
 function finish(){
  context!.font="20px sans-serif";context!.fillStyle="#495267";context!.fillText("Page "+(page+1),left,1440);
  if(page)doc.addPage();
  doc.addImage(canvas.toDataURL("image/jpeg",0.88),"JPEG",0,0,210,297);
  page++;
 }
 function write(text:string,bold=false){
  const step=bold?34:30;
  for(const line of text.replace(/\r\n?/gu,"\n").replace(/\t/gu,"    ").split("\n")){
   const display=()=>{
    if(y+step>bottom){finish();start();}
    context!.font=(bold?"bold 27px":"22px")+" sans-serif";
    context!.fillStyle=bold?"#302855":"#162033";
   };
   display();
   let buffer="";
   const paint=()=>{display();context!.fillText(buffer,left,y);y+=step;buffer="";};
   for(const part of line.split(/(\s+)/u)){
    if(context!.measureText(buffer+part).width<=right-left){buffer+=part;continue;}
    if(buffer.trim())paint();
    for(const ch of part.trimStart()){
     if(context!.measureText(buffer+ch).width>right-left)paint();
     buffer+=ch;
    }
   }
   paint();
  }
 }
 start();
 for(const block of blocks){
  if(y+90>bottom){finish();start();}
  write(block.title,true);
  for(const line of block.text)write(line);
  y+=16;
 }
 finish();canvas.width=0;
 return doc.output("blob");
}
