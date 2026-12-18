import {expect,test} from "@playwright/test";
import {readFile} from "node:fs/promises";
test("invoice review loads a CSV, quarantines duplicates, and exports only ready rows",async({page})=>{
  await page.goto("/tools/invoice-batch-review");
  await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
  const header="invoice_id,customer,invoice_date,due_date,currency,amount";
  const ready="ONE,Acme,2026-01-01,2026-01-30,USD,12.0001";
  const duplicate="DUP,Acme,2026-01-01,2026-01-30,USD,200";
  await page.getByLabel("Open local file",{exact:true}).setInputFiles({name:"invoices.csv",mimeType:"text/csv",buffer:Buffer.from([header,ready,duplicate,duplicate].join("\n"))});
  await expect(page.getByRole("textbox",{name:"Invoice CSV source"})).toHaveValue(/DUP/);
  await page.getByRole("button",{name:"Review invoice batch"}).click();
  await expect(page.getByText("1 ready · 2 need attention")).toBeVisible();
  const [download]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:"Download ready invoices"}).click()]);
  expect(await readFile(await download.path(),"utf8")).toBe([header,ready].join("\r\n"));
});
