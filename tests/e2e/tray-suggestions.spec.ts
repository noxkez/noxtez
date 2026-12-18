import {expect,test} from "@playwright/test";

test("regional Windows CSV opens the actual file in the delimiter converter",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
  const input='id;name\n001;"tea; coffee"';
  await page.getByLabel("Choose files",{exact:true}).setInputFiles({name:"regional.csv",mimeType:"application/vnd.ms-excel",buffer:Buffer.from(input)});
  await expect(page.getByText("CSV (semicolon-delimited)",{exact:false})).toBeVisible();
  const tools=page.getByRole("group",{name:"Tools for regional.csv"});
  await expect(tools.getByRole("button",{name:"CSV Studio",exact:true})).toHaveCount(0);
  await tools.getByRole("button",{name:"CSV Delimiter Converter",exact:true}).click();
  await expect(page.getByRole("textbox",{name:"Delimited text"})).toHaveValue(input);
  await expect(page.getByLabel("From delimiter")).toHaveValue("semicolon");
  await page.getByRole("button",{name:"Convert delimiter",exact:true}).click();
  await expect(page.getByRole("region",{name:"Converted result"})).toContainText("2 records converted");
});

test("file tray distinguishes invalid, unknown, and unprocessable files",async({page})=>{
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
  await page.getByLabel("Choose files",{exact:true}).setInputFiles([
    {name:"garbage.xlsx",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",buffer:Buffer.from("this isn't an Excel file")},
    {name:"unknown.xyztest",mimeType:"application/octet-stream",buffer:Buffer.from("unknown payload")},
    {name:"too-large.html",mimeType:"text/html",buffer:Buffer.from("<p>"+"a".repeat(100_000)+"</p>")}
  ]);
  await expect(page.getByText("Does not match a valid Excel workbook",{exact:false})).toBeVisible();
  await expect(page.getByText("Unsupported file type",{exact:false})).toBeVisible();
  const html=page.getByRole("group",{name:"Tools for too-large.html"});
  await expect(html.getByText("This file exceeds the available tool limit",{exact:false})).toBeVisible();
  await expect(html.getByRole("button",{name:"HTML Formatter"})).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Package as ZIP"})).toBeVisible();
});
