import {test,expect} from "@playwright/test";
import {readFile} from "node:fs/promises";
import {unzipSync,strFromU8} from "fflate";

test("mobile CSV splitter downloads UTF-8 records and a valid ZIP",async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/tools/csv-split");
  await expect(page.getByRole("heading",{name:"Split CSV",exact:true})).toBeVisible();
  await page.locator('html[data-large]').waitFor();
  await page.getByLabel("Open local file").setInputFiles({name:"orders.csv",mimeType:"text/csv",buffer:Buffer.from('id,city\n01,"São,\nPaulo"\n02,東京\n03,Paris')});
  await expect(page.getByRole("button",{name:"Split CSV",exact:true})).toBeEnabled();
  await page.getByLabel("Rows per file (excluding the header)").fill("2");
  await page.getByRole("button",{name:"Split CSV",exact:true}).click();
  await expect(page.getByText("3 data rows in 2 files.")).toBeVisible();
  const pending=page.waitForEvent("download");
  await page.getByRole("button",{name:"Download all as ZIP"}).click();
  const file=await pending;
  const data=unzipSync(await readFile((await file.path())!));
  expect(file.suggestedFilename()).toBe("csv-parts.zip");
  expect(strFromU8(data["orders-part-001.csv"])).toBe('id,city\r\n01,"São,\nPaulo"\r\n02,東京');
  expect(strFromU8(data["orders-part-002.csv"])).toBe("id,city\r\n03,Paris");
});

test("CSV append catches missing headers and combines in reordered file sequence",async ({page})=>{
  await page.goto("/tools/csv-append");
  await expect(page.getByRole("heading",{name:"Append CSV Files",exact:true})).toBeVisible();
  await page.locator('html[data-large]').waitFor();
  await page.getByLabel("Open local file").setInputFiles([
    {name:"first.csv",mimeType:"text/csv",buffer:Buffer.from("id,amount\n01,-20")},
    {name:"next.csv",mimeType:"text/csv",buffer:Buffer.from("amount,id,city\n7,02,東京")}
  ]);
  await page.getByRole("button",{name:"Append CSV files",exact:true}).click();
  await expect(page.getByText("next.csv does not have the same headers",{exact:false})).toBeVisible();
  await page.getByRole("button",{name:"Move file 2 up"}).click();
  await page.getByLabel("Column matching").selectOption("union");
  await page.getByRole("button",{name:"Append CSV files",exact:true}).click();
  await expect(page.getByText("2 data rows in 1 file.")).toBeVisible();
  const pending=page.waitForEvent("download");
  await page.getByRole("button",{name:"Download appended CSV"}).click();
  expect(await readFile((await (await pending).path())!,"utf-8")).toBe("amount,id,city\r\n7,02,東京\r\n-20,01,");
});

test("phone file drop opens the CSV append workspace with both local files",async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/");
  await page.locator('html[data-large]').waitFor();
  await page.getByLabel("Choose files",{exact:true}).setInputFiles([
    {name:"march.csv",mimeType:"text/csv",buffer:Buffer.from("order,city\n01,Delhi")},
    {name:"april.csv",mimeType:"text/csv",buffer:Buffer.from("city,order\nTokyo,02")}
  ]);
  await page.getByRole("button",{name:"Append CSV Files",exact:true}).click();
  await expect(page).toHaveURL(/\/tools\/csv-append$/);
  await expect(page.getByText("1. march.csv",{exact:true})).toBeVisible();
  await expect(page.getByText("2. april.csv",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Append CSV files",exact:true}).click();
  await expect(page.getByText("2 data rows in 1 file.")).toBeVisible();
});
