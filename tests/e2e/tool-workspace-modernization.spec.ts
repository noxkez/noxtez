import { expect, test } from "@playwright/test";

test("mobile processor shows inputs and outputs, explains errors, and jumps to a fresh result",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/tools/json-format");
  await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
  await expect(page.getByRole("heading",{name:"JSON Formatter",exact:true})).toBeVisible();
  await expect(page.locator(".tool-intro p")).toBeVisible();
  await expect(page.locator(".tool-facts")).toContainText("On this device");
  const processorError=page.locator(".processor-input .form-error[role=alert]");
  const text=page.getByRole("textbox",{name:"Source text"});
  await text.fill("{");
  await page.getByRole("button",{name:"Run tool",exact:true}).click();
  await expect(processorError).toBeVisible();
  await text.fill('{"a":1}');
  await page.getByRole("button",{name:"Run tool",exact:true}).click();
  await expect(page.locator(".tool-output-text")).toContainText('"a": 1');
  await expect(processorError).toHaveCount(0);
  await page.getByRole("button",{name:"Go to result",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Result",exact:true})).toBeFocused();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test("visual studio discloses actual file limits and reports rejected files",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/tools/pdf-editor");
  await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
  await expect(page.locator(".tool-facts")).toContainText("25.0 MB per file");
  await expect(page.getByRole("button",{name:"Choose a file",exact:true})).toBeVisible();
  await page.getByLabel("Open local file").setInputFiles({name:"bad.pdf",mimeType:"application/pdf",buffer:Buffer.from("not a PDF")});
  await expect(page.locator(".visual-studio").getByRole("alert")).toContainText("does not match");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
