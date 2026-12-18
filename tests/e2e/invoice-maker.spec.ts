import {expect,test} from "@playwright/test";
import {PDFDocument} from "pdf-lib";
import {readFile} from "node:fs/promises";

test("mobile invoice builder previews complete details and exports a paginated PDF",async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto("/tools/invoice-maker");
 await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
 const studio=page.locator(".visual-studio");
 const enter=(label:string,value:string)=>studio.getByLabel(label,{exact:true}).fill(value);
 await enter("Business / sender name","Noxtez");
 await enter("Sender address","Sender House\nLondon");
 await enter("Customer name","客户 Trading");
 await enter("Customer / account number","CUST-07");
 await enter("Billing address","Billing Lane\nSingapore");
 await enter("Shipping address","Warehouse 15");
 await enter("Invoice number","ADV-7");
 await enter("Invoice date","2030-01-01");
 await enter("Due date","2030-02-01");
 await enter("Purchase order reference","PO-2");
 await enter("Notes","Please keep each line.\n".repeat(65));
 for(let index=1;index<=5;index++){
  if(index>1) await studio.getByRole("button",{name:"Add item",exact:true}).click();
  const item=studio.getByRole("group",{name:"Item "+index,exact:true});
  await item.getByLabel("Description",{exact:true}).fill("Services "+index);
  await item.getByLabel("SKU / HSN / SAC",{exact:true}).fill("SVC-1");
  await item.getByLabel("Unit rate",{exact:true}).fill("10");
  await item.getByLabel("Discount (%)",{exact:true}).fill("10");
  await item.getByLabel("Tax (%)",{exact:true}).fill("20");
 }
 await studio.getByRole("button",{name:"Preview invoice"}).click();
 const preview=studio.getByRole("region",{name:"Invoice preview"});
 await expect(preview.getByText("Customer/account number: CUST-07",{exact:true})).toBeVisible();
 await expect(preview.getByText("Warehouse 15",{exact:true})).toBeVisible();
 await expect(preview.getByText("客户 Trading",{exact:true})).toBeVisible();
 const [json]=await Promise.all([page.waitForEvent("download"),preview.getByRole("button",{name:"Download invoice data (JSON)"}).click()]);
 expect(JSON.parse(await readFile(await json.path(),"utf8")).details.customer).toBe("客户 Trading");
 await expect(preview.getByText("Amount due: 54.00",{exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 const [download]=await Promise.all([page.waitForEvent("download"),preview.getByRole("button",{name:"Download invoice PDF"}).click()]);
 expect(download.suggestedFilename()).toBe("invoice-ADV-7.pdf");
 const doc=await PDFDocument.load(await readFile(await download.path()));
 expect(doc.getPageCount()).toBeGreaterThan(1);
});

test("invoice print uses an isolated text document and keeps unicode details",async({page})=>{
 await page.goto("/tools/invoice-maker");
 await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
 const studio=page.locator(".visual-studio");
 const enter=(label:string,value:string)=>studio.getByLabel(label,{exact:true}).fill(value);
 await enter("Business / sender name","Noxtez");
 await enter("Customer name","తెలుగు & <Customer>");
 await enter("Customer / account number","C-007");
 await enter("Invoice number","PRINT-1");
 await enter("Invoice date","2030-01-01");
 await enter("Description","Design");
 await enter("Unit rate","125");
 await studio.getByRole("button",{name:"Preview invoice"}).click();
 await page.evaluate(()=>{
   const append=document.body.append.bind(document.body);
   document.body.append=(...nodes:(Node|string)[])=>{
     append(...nodes);
     for(const node of nodes){
       if(!(node instanceof HTMLIFrameElement)||node.title!=="Invoice print view"||!node.contentWindow)continue;
       const frame=node;
       node.contentWindow.print=()=>{
         document.documentElement.dataset.qaPrint=frame.contentDocument?.body.innerText??"";
         frame.contentWindow?.dispatchEvent(new Event("afterprint"));
       };
     }
   };
 });
 await studio.getByRole("button",{name:"Print / Save as PDF",exact:true}).click();
 const printed=await page.locator("html").getAttribute("data-qa-print");
 expect(printed).toContain("తెలుగు & <Customer>");
 expect(printed).toContain("Customer/account number: C-007");
 expect(printed).toContain("Amount due: 125.00");
 await expect(page.locator('iframe[title="Invoice print view"]')).toHaveCount(0);
});
