import {expect,test} from "@playwright/test";
import {PDFDocument,StandardFonts} from "pdf-lib";
import {readFile} from "node:fs/promises";

const lines=["Invoice Number: INV-482","Bill To: Acme","Invoice Date: 2026-01-12","Due Date: 2026-02-04","Invoice Total: USD 120.00"];

for(const kind of ["PDF","PNG","scanned PDF"] as const)test("invoice "+kind+" reads, allows corrections, and downloads reviewed CSV",async({page})=>{
 test.setTimeout(120_000);
 const external:string[]=[];
 const origin=new URL(String(test.info().project.use.baseURL)).origin;
 await page.route("**/*",route=>{
   if(new URL(route.request().url()).origin===origin)return route.continue();
   external.push(route.request().url());return route.abort();
 });
 await page.goto("/tools/invoice-batch-review");
 await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
 let bytes:Buffer;
 if(kind==="PDF"){
   const pdf=await PDFDocument.create(), font=await pdf.embedFont(StandardFonts.Helvetica), sheet=pdf.addPage();
   lines.forEach((line,index)=>sheet.drawText(line,{x:40,y:760-index*46,size:22,font}));
   bytes=Buffer.from(await pdf.save());
 }else{
   const uri=await page.evaluate(input=>{
     const c=document.createElement("canvas");c.width=1000;c.height=420;
     const ctx=c.getContext("2d")!;ctx.fillStyle="white";ctx.fillRect(0,0,c.width,c.height);
     ctx.fillStyle="black";ctx.font="36px sans-serif";input.forEach((line,i)=>ctx.fillText(line,40,60+i*64));
     return c.toDataURL();
   },lines);
   bytes=Buffer.from(uri.split(",")[1],"base64");
   if(kind==="scanned PDF"){
     const pdf=await PDFDocument.create(),image=await pdf.embedPng(bytes);
     const sheet=pdf.addPage([1000,420]);
     sheet.drawImage(image,{x:0,y:0,width:1000,height:420});
     bytes=Buffer.from(await pdf.save());
   }
 }
 await page.getByLabel("Choose invoice PDFs or photos").setInputFiles({name:kind==="PNG"?"sample.png":"sample.pdf",mimeType:kind==="PNG"?"image/png":"application/pdf",buffer:bytes});
 const card=page.getByRole("group",{name:kind==="PNG"?"sample.png":"sample.pdf"});
 await expect(card.getByRole("textbox",{name:"Invoice ID",exact:true})).toHaveValue("INV-482",{timeout:80_000});
 await card.getByRole("textbox",{name:"Amount",exact:true}).fill("125.50");
 await card.getByRole("button",{name:"Add checked row to CSV"}).click();
 await page.getByRole("button",{name:"Review invoice batch"}).click();
 await expect(page.getByText("1 ready · 0 need attention")).toBeVisible();
 const [dl]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:"Download ready invoices"}).click()]);
 expect(await readFile(await dl.path(),"utf8")).toContain("INV-482,Acme,2026-01-12,2026-02-04,USD,125.50");
 expect(external).toEqual([]);
});
