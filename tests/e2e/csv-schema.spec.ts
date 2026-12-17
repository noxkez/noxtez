import {test,expect} from "@playwright/test";
import {readFile} from "node:fs/promises";

test("CSV Schema Validator sets column rules and downloads a local issue report on mobile",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/tools/csv-schema");
  await expect(page.getByRole("heading",{name:"CSV Schema Validator",exact:true})).toBeVisible();
  const picker=page.getByLabel("CSV file",{exact:true});
  await expect(picker).toBeEnabled();
  await picker.setInputFiles({name:"import.csv",mimeType:"text/csv",buffer:Buffer.from("ID,Qty\n001,3\n001,no\n002, \n")});
  await page.getByRole("group",{name:"ID",exact:true}).getByRole("checkbox",{name:"Unique",exact:true}).check();
  const qty=page.getByRole("group",{name:"Qty",exact:true});
  await qty.getByRole("checkbox",{name:"Required",exact:true}).check();
  await qty.getByRole("combobox",{name:"Type",exact:true}).selectOption("Whole number");
  await page.getByRole("button",{name:"Validate CSV",exact:true}).click();
  await expect(page.locator(".visual-studio").getByRole("status")).toContainText("3 issues in 2 of 3 records");
  const pending=page.waitForEvent("download");
  await page.getByRole("button",{name:"Download issues CSV",exact:true}).click();
  const file=await pending;
  expect(file.suggestedFilename()).toBe("csv-validation-report.csv");
  expect(await readFile(await file.path(),"utf8")).toBe("Record,Column,Issue,Expected\r\n3,ID,duplicate,Unique value; first appears in record 2\r\n3,Qty,type,Whole number\r\n4,Qty,required,Nonblank value");
});
