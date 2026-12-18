import {readFile} from "node:fs/promises";
import {parseCsv} from "../../src/engine/csv";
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

test("compares composite IDs and exact amounts locally and downloads actionable exceptions",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/tools/csv-reconciliation");
  await expect(page.getByRole("heading",{name:"CSV Reconciliation",exact:true})).toBeVisible();
  const unexpectedRequests:string[]=[];
  page.on("request",request=>{
    if(new URL(request.url()).origin!==new URL(page.url()).origin || request.method()!=="GET")
      unexpectedRequests.push(request.method()+" "+request.url());
  });
  await page.getByLabel("Left CSV",{exact:true}).setInputFiles({
    name:"settlement-a.csv",mimeType:"text/csv",buffer:Buffer.from("id,account,amount\n001,north,9007199254740993.123456789012\n001,south,-1.00\n1,south,-1.00\n")
  });
  await page.getByLabel("Right CSV",{exact:true}).setInputFiles({
    name:"settlement-b.csv",mimeType:"text/csv",buffer:Buffer.from("reference,account,net\n001,north,9007199254740993.123456789013\n001,south,broken\n")
  });
  await page.getByLabel(/Left key column \(/).selectOption("0");
  await page.getByLabel(/Right key column \(/).selectOption("0");
  await page.getByRole("button",{name:"Add key pair",exact:true}).click();
  await page.getByLabel(/Left key column 2/).selectOption("1");
  await page.getByLabel(/Right key column 2/).selectOption("1");
  await page.getByRole("checkbox",{name:"Compare amounts",exact:true}).check();
  await page.getByLabel("Left amount column",{exact:true}).selectOption("2");
  await page.getByLabel("Right amount column",{exact:true}).selectOption("2");
  await page.getByRole("button",{name:"Compare CSVs",exact:true}).click();
  await expect(page.getByText("Matched: 2",{exact:true})).toBeVisible();
  await expect(page.getByText("Left only: 1",{exact:true})).toBeVisible();
  await expect(page.getByText("Amount differences: 1",{exact:true})).toBeVisible();
  await expect(page.getByText("Invalid amounts: 1",{exact:true})).toBeVisible();
  await expect(page.getByText(/Delta: 0\.000000000001/)).toBeVisible();
  await expect(page.getByText(/Check the amount in the right CSV/)).toBeVisible();
  const pending=page.waitForEvent("download");
  await page.getByRole("button",{name:"Download full report"}).click();
  const bytes=await readFile(await (await pending).path(),"utf8");
  const report=parseCsv(bytes);
  expect(report.headers).toContain("Delta (right minus left)");
  expect(report.data[0]).toEqual(["matched","001","north","2","2","different","9007199254740993.123456789012","9007199254740993.123456789013","0.000000000001","Review the amount difference (right minus left)."]);
  expect(unexpectedRequests).toEqual([]);
});
