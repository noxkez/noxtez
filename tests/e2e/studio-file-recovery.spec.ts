import {devices,test,expect} from "@playwright/test";
import {readFile} from "node:fs/promises";

test.use({...devices["Pixel 7"],serviceWorkers:"block"});

test("CSV Append restores active files in the same tab and keeps cross-tab access optional",async({page,context})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/tools/csv-append");
  await page.locator("html[data-large]").waitFor();
  const source=page.getByLabel("Open local file",{exact:true});
  const files=[
    {name:"original-a.csv",mimeType:"text/csv",buffer:Buffer.from("id,city\n001,Delhi")},
    {name:"original-b.csv",mimeType:"text/csv",buffer:Buffer.from("id,city\n002,東京")},
  ];
  const keep=page.getByRole("checkbox",{name:"Keep these files on this device"});
  const first=page.getByText("1. original-a.csv",{exact:true});
  const second=page.getByText("2. original-b.csv",{exact:true});
  const matching=page.getByLabel("Column matching");
  const checkSettings=()=>page.evaluate(()=>[localStorage.getItem("noxtez:history"),localStorage.getItem("noxtez:copies"),
    Object.keys(sessionStorage).filter(key=>key.startsWith("noxtez:tool-draft:"))]);
  await source.setInputFiles(files);
  await expect(first).toBeVisible();
  await expect(second).toBeVisible();
  await expect(keep).not.toBeChecked();
  await page.reload();
  await expect(page).toHaveURL(/\/tools\/csv-append$/);
  await page.locator("html[data-large]").waitFor();
  await expect(first).toBeVisible();
  await expect(second).toBeVisible();
  await expect(keep).not.toBeChecked();
  const fresh=await context.newPage();
  await fresh.goto("/tools/csv-append");
  await fresh.locator("html[data-large]").waitFor();
  await expect(fresh.getByText("1. original-a.csv",{exact:true})).toHaveCount(0);
  await fresh.close();
  const defaultMatching=await matching.inputValue();
  await matching.selectOption("union");
  await keep.click();
  await expect(keep).toBeChecked();
  expect(await checkSettings()).toEqual([null,null,[]]);
  const other=await context.newPage();
  await other.goto("/tools/csv-append");
  await other.locator("html[data-large]").waitFor();
  await expect(other.getByText("1. original-a.csv",{exact:true})).toBeVisible();
  expect(await other.evaluate(()=>sessionStorage.getItem("noxtez:workspace-tab"))).toBeNull();
  await other.close();

  await page.reload();
  await expect(page).toHaveURL(/\/tools\/csv-append$/);
  await expect(first).toBeVisible();
  await expect(second).toBeVisible();
  await expect(keep).toBeChecked();
  await expect(matching).toHaveValue(defaultMatching);
  expect(await checkSettings()).toEqual([null,null,[]]);
  await page.getByRole("button",{name:"Append CSV files",exact:true}).click();
  const download=page.waitForEvent("download");
  await page.getByRole("button",{name:"Download appended CSV",exact:true}).click();
  expect(await readFile((await (await download).path())!,"utf8")).toBe("id,city\r\n001,Delhi\r\n002,東京");

  await keep.click();
  await expect(keep).not.toBeChecked();
  await expect(second).toBeVisible();
  await page.reload();
  await page.locator("html[data-large]").waitFor();
  await expect(first).toBeVisible();
  await expect(second).toBeVisible();
  await expect(keep).not.toBeChecked();
  await page.getByRole("button",{name:"Clear",exact:true}).click();
  await expect(first).toHaveCount(0);
  await page.reload();
  await page.locator("html[data-large]").waitFor();
  await expect(first).toHaveCount(0);

  // Settings must clear active copies, even with history and Keep off.
  await source.setInputFiles(files);
  await expect(first).toBeVisible();
  await page.goto("/settings");
  await page.getByRole("button",{name:"Clear local data",exact:true}).click();
  await page.getByRole("button",{name:"Confirm clear",exact:true}).click();
  await expect(page.getByRole("button",{name:"Clear local data",exact:true})).toBeVisible();
  await page.goto("/tools/csv-append");
  await page.locator("html[data-large]").waitFor();
  await expect(first).toHaveCount(0);
  await expect(second).toHaveCount(0);
});
