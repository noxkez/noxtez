import { expect, test } from "@playwright/test";
test("compares two CSVs on mobile and downloads a report",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/tools/csv-reconciliation");
  await expect(page.getByRole("heading",{name:"CSV Reconciliation",exact:true})).toBeVisible();
  await page.getByLabel("Left CSV",{exact:true}).setInputFiles({name:"left.csv",mimeType:"text/csv",buffer:Buffer.from("id\n001\n001\n002\n")});
  await page.getByLabel("Right CSV",{exact:true}).setInputFiles({name:"right.csv",mimeType:"text/csv",buffer:Buffer.from("ref\n001\n003\n")});
  await page.getByLabel(/Left key column/).selectOption("0");
  await page.getByLabel(/Right key column/).selectOption("0");
  await page.getByRole("button",{name:"Compare CSVs"}).click();
  await expect(page.getByText("Duplicate keys: 1",{exact:true})).toBeVisible();
  await expect(page.getByText("Left only: 1",{exact:true})).toBeVisible();
  await expect(page.getByText("Right only: 1",{exact:true})).toBeVisible();
  const pending = page.waitForEvent("download");
  await page.getByRole("button",{name:"Download full report"}).click();
  expect((await pending).suggestedFilename()).toBe("csv-reconciliation.csv");
});
