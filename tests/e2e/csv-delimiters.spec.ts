import {expect,test} from "@playwright/test";
import {readFile} from "node:fs/promises";
test("mobile delimiter converter opens a quoted regional CSV and downloads TSV",async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto("/tools/csv-delimiters");
 await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
 await page.getByLabel(/Open local CSV/).setInputFiles({name:"regional.csv",mimeType:"text/csv",buffer:Buffer.from('id;name\n01;"tea; coffee"')});
 await expect(page.getByRole("textbox",{name:"Delimited text"})).toHaveValue('id;name\n01;"tea; coffee"');
 await page.getByLabel("From delimiter").selectOption("semicolon");
 await page.getByLabel("To delimiter").selectOption("tab");
 await page.getByRole("button",{name:"Convert delimiter",exact:true}).click();
 await expect(page.getByRole("region",{name:"Converted result"})).toContainText("2 records converted");
 const pending=page.waitForEvent("download");
 await page.getByRole("button",{name:"Download converted file"}).click();
 const download=await pending;
 expect(download.suggestedFilename()).toBe("converted.tsv");
 expect(await readFile(await download.path(),"utf8")).toBe("id\tname\r\n01\ttea; coffee");
});
