import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";

const secretNeedle = "WORKBENCH_FIXTURE_X2Q70";
const csvFile = (name: string, content: string) => ({
  name, mimeType: "text/csv", buffer: Buffer.from(content)
});
const workbenchInput = (page: Page) => page.locator('input[type="file"][aria-label="Choose a file"]');
const button = (page: Page, name: string) => page.getByRole("button", {name, exact: true});
async function choose(page: Page, file: ReturnType<typeof csvFile>) {
  await expect(page.getByRole("button", {name:/^Choose (?:a|another) file$/})).toBeEnabled();
  await workbenchInput(page).setInputFiles(file);
}

async function downloadResult(page: Page) {
  const pending = page.waitForEvent("download");
  await button(page, "Download result").click();
  const download = await pending;
  return {name: download.suggestedFilename(), bytes: await readFile(await download.path())};
}

test.describe("private file workbench", () => {
  test.use({serviceWorkers: "block"});

  test("mobile Home hands off a real file, while the standalone tool still opens", async ({page}) => {
    await page.setViewportSize({width: 390, height: 844});
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-large", /^[01]$/);
    await page.getByLabel("Choose files", {exact: true}).setInputFiles(
      csvFile("mobile-leads.csv", "id;name\n0001;Tea\n0002;Coffee"));
    const directTools = page.getByRole("group", {name: "Tools for mobile-leads.csv"});
    await expect(directTools.getByRole("button", {name: "CSV Delimiter Converter", exact: true})).toBeVisible();
    await button(page, "Open in Workbench").click();
    await expect(page).toHaveURL(/\/workbench(?:[/?#]|$)/);
    await expect(page.getByText("mobile-leads.csv", {exact: true})).toBeVisible();
    await expect(button(page, "Trim spaces")).toBeVisible();
    await page.reload();
    await expect(page).toHaveURL(/\/workbench(?:[/?#]|$)/);
    await expect(page.getByRole("heading",{name:"mobile-leads.csv",exact:true})).toBeVisible();
    await expect(button(page,"Trim spaces")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
    await page.goto("/tools/csv-delimiters");
    await expect(page.getByRole("textbox", {name: "Delimited text"})).toBeVisible();
  });

  test("CSV cleanup and recipe reuse produce exact JSON without sending file data", async ({page, baseURL}) => {
    const unexpectedRequests: string[] = [];
    const origin = new URL(baseURL!).origin;
    await page.route("**/*", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (["blob:", "data:"].includes(url.protocol)) return route.continue();
      if (url.origin !== origin || !["GET", "HEAD"].includes(req.method()) ||
          url.href.includes(secretNeedle) || req.postData()?.includes(secretNeedle)) {
        unexpectedRequests.push(req.method() + " " + url.origin + url.pathname);
        return route.abort();
      }
      return route.continue();
    });

    await page.goto("/workbench");
    await choose(page, csvFile("leads.csv",
      'id,name,email\n0001,  Tea  ,' + secretNeedle + '@example.test\n0001,Tea,' +
      secretNeedle + '@example.test\n0002,,buyer@example.test'));
    await expect(page.getByText("leads.csv", {exact: true})).toBeVisible();
    for (const step of ["Trim spaces", "Remove duplicate rows", "Fill blank cells", "Mask emails", "Convert to JSON"]) {
      await button(page, step).click();
    }
    const fill = page.getByLabel("Fill value", {exact: true});
    const localFill = secretNeedle + "_never_saved";
    await fill.fill(localFill);
    await button(page, "Save recipe").click();
    await expect(page.getByText("Recipe saved in this browser. Files, fill values, and confirmations are not part of it.")).toBeVisible();
    expect(await page.evaluate(value => Object.values(localStorage).some(entry => entry.includes(value)), secretNeedle)).toBe(false);
    await button(page, "Run steps").click();
    const first = await downloadResult(page);
    expect(first.name).toMatch(/\.json$/);
    expect(JSON.parse(first.bytes.toString("utf8"))).toEqual([
      {id: "0001", name: "Tea", email: "[REDACTED]"},
      {id: "0002", name: localFill, email: "[REDACTED]"}
    ]);

    await button(page, "Close this file").click();
    await expect(page.getByText("File closed.", {exact: true})).toBeVisible();
    await page.reload();
    await choose(page, csvFile("next-week.csv",
      "id,name,email\n0003,  Cocoa  ,refresh@example.test\n0003,Cocoa,refresh@example.test\n0004,,"));
    await button(page, "Load saved recipe").click();
    await expect(fill).toHaveValue("");
    await fill.fill("Unknown");
    await button(page, "Run steps").click();
    const second = await downloadResult(page);
    expect(second.name).toMatch(/\.json$/);
    expect(JSON.parse(second.bytes.toString("utf8"))).toEqual([
      {id: "0003", name: "Cocoa", email: "[REDACTED]"},
      {id: "0004", name: "Unknown", email: "Unknown"}
    ]);
    expect(unexpectedRequests).toEqual([]);
  });

  test("direct file recovers in this tab; opt-in copy reopens in a new tab without private options", async ({page, context}) => {
    const fileName = "browser-Recovery.csv";
    const fileContent = csvFile(fileName, "id,value\n0001, sample \n0002,");
    const filename = page.getByRole("heading",{name:fileName,exact:true});
    await page.goto("/workbench");
    await choose(page, fileContent);
    await expect(filename).toBeVisible();
    await page.reload();
    await expect(page).toHaveURL(/\/workbench(?:[/?#]|$)/);
    await expect(filename).toBeVisible();
    await expect(button(page,"Trim spaces")).toBeVisible();
    const fresh=await context.newPage();
    await fresh.goto("/workbench");
    await expect(button(fresh,"Choose a file")).toBeEnabled();
    await expect(fresh.getByRole("heading",{name:fileName,exact:true})).toHaveCount(0);
    await fresh.close();
    await button(page, "Trim spaces").click();
    await button(page, "Fill blank cells").click();
    await page.getByLabel("Fill value").fill("private original");
    await button(page, "Run steps").click();
    await expect(button(page, "Download result")).toBeVisible();
    await button(page, "Save browser copy").click();
    await expect(page.getByText("Saved a browser copy of this file and its step list.")).toBeVisible();
    const reopen=await context.newPage();
    await reopen.clock.setFixedTime(new Date(Date.now()+31*24*60*60*1000));
    await reopen.goto("/workbench");
    await expect(reopen.getByRole("heading",{name:fileName,exact:true})).toBeVisible();
    await expect(reopen.getByLabel("Fill value")).toHaveValue("");
    await expect(button(reopen, "Download result")).toHaveCount(0);
    await reopen.getByLabel("Fill value").fill("Unknown");
    await button(reopen, "Run steps").click();
    const output = await downloadResult(reopen);
    expect(output.bytes.toString("utf8").trim().split(/\r?\n/)).toEqual(["id,value", "0001,sample", "0002,Unknown"]);
    await button(reopen,"Forget saved copy").click();
    await expect(reopen.getByText("Saved browser copy forgotten.",{exact:true})).toBeVisible();
    await expect(button(page,"Forget saved copy")).toHaveCount(0);
    await reopen.reload();
    await expect(button(reopen,"Choose a file")).toBeEnabled();
    await expect(reopen.getByRole("heading",{name:fileName,exact:true})).toHaveCount(0);
    await reopen.close();
  });

  test("opening another file preserves the saved copy and stale confirmation cannot overwrite a replacement",async({page,context})=>{
    await page.goto("/workbench");
    await choose(page,csvFile("first.csv","id,value\n1,first"));
    await button(page,"Save browser copy").click();
    await expect(button(page,"Forget saved copy")).toBeVisible();
    await choose(page,csvFile("unsaved.csv","id,value\n1,unsaved"));
    await button(page,"Open saved copy").click();
    await expect(page.getByRole("heading",{name:"first.csv",exact:true})).toBeVisible();
    await choose(page,csvFile("stale.csv","id,value\n1,stale"));
    await button(page,"Replace saved copy").click();

    const other=await context.newPage();
    await other.goto("/workbench");
    await expect(other.getByRole("heading",{name:"first.csv",exact:true})).toBeVisible();
    await choose(other,csvFile("winner.csv","id,value\n1,winner"));
    await button(other,"Replace saved copy").click();
    await button(other,"Confirm replacement").click();
    await expect(other.getByText("Saved a browser copy of this file and its step list.")).toBeVisible();

    await button(page,"Confirm replacement").click();
    await expect(page.getByRole("alert").filter({hasText:"The saved copy changed in another tab."})).toBeVisible();
    await button(page,"Open saved copy").click();
    await expect(page.getByRole("heading",{name:"winner.csv",exact:true})).toBeVisible();
    await other.close();
  });

  test("image downsize and WebP export retain the same aspect ratio", async ({page}) => {
    await page.goto("/workbench");
    const png = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 120; canvas.height = 80;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "rgb(20, 70, 200)";
      ctx.fillRect(0, 0, 120, 80);
      return canvas.toDataURL("image/png").split(",")[1];
    });
    await choose(page, {
      name: "synthetic-blue.png", mimeType: "image/png", buffer: Buffer.from(png, "base64")
    });
    await button(page, "Downsize").click();
    await page.getByLabel("Maximum long side (px)", {exact: true}).fill("60");
    await button(page, "Convert to WebP").click();
    await button(page, "Run steps").click();
    const result = await downloadResult(page);
    expect(result.name).toMatch(/\.webp$/);
    expect(result.bytes.subarray(0, 4).toString("ascii")).toBe("RIFF");
    expect(result.bytes.subarray(8, 12).toString("ascii")).toBe("WEBP");
    expect(await page.evaluate(async (data) => {
      const binary = Uint8Array.from(atob(data), c => c.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([binary], {type: "image/webp"}));
      try {return [bitmap.width, bitmap.height];} finally {bitmap.close();}
    }, result.bytes.toString("base64"))).toEqual([60, 40]);
  });

  test("PDF metadata stripping exports a valid copy and preserves pages", async ({page}) => {
    const original = await PDFDocument.create();
    original.addPage([612, 792]);
    original.getPage(0).drawText("Synthetic marker, page content stays");
    original.addPage([400, 500]);
    original.setTitle("Remove the title");
    original.setAuthor("Remove the author");
    await page.goto("/workbench");
    await choose(page, {
      name: "synthetic-two-page.pdf", mimeType: "application/pdf", buffer: Buffer.from(await original.save())
    });
    await button(page, "Strip document metadata").click();
    await button(page, "Run steps").click();
    const result = await downloadResult(page);
    expect(result.name).toMatch(/\.pdf$/);
    const stripped = await PDFDocument.load(result.bytes, {updateMetadata: false});
    expect(stripped.getTitle()).toBeUndefined();
    expect(stripped.getAuthor()).toBeUndefined();
    expect(stripped.getPages().map(p => p.getSize())).toEqual([
      {width: 612, height: 792}, {width: 400, height: 500}
    ]);
    expect(stripped.getPage(0).node.Contents()).toBeDefined();
  });

  test("blank-page removal requires confirmation and keeps a scanned page", async ({page}) => {
    await page.goto("/workbench");
    const png = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 8;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "rgb(20, 70, 200)";
      ctx.fillRect(0, 0, 8, 8);
      return canvas.toDataURL("image/png").split(",")[1];
    });
    const original = await PDFDocument.create();
    original.addPage([300, 400]).drawText("Selectable synthetic text");
    original.addPage([350, 450]);
    const scan = await original.embedPng(Buffer.from(png, "base64"));
    original.addPage([400, 500]).drawImage(scan, {x: 10, y: 10, width: 100, height: 100});
    await choose(page, {
      name: "synthetic-blank-and-scan.pdf", mimeType: "application/pdf", buffer: Buffer.from(await original.save())
    });
    await expect(page.getByText("Verified blank page(s): 2.", {exact: true})).toBeVisible();
    await expect(page.getByText("Image-only, possibly scanned page(s): 3. These are not blank pages.", {exact: true})).toBeVisible();
    await button(page, "Remove verified blank pages").click();
    await button(page, "Run steps").click();
    await expect(page.getByRole("alert").filter({hasText: "Review and confirm blank-page removal before running the steps."})).toBeVisible();
    await expect(button(page, "Download result")).toHaveCount(0);
    await page.getByRole("checkbox", {name: "I reviewed the blank-page candidates and want to remove them from the copy."}).check();
    await button(page, "Run steps").click();
    const result = await downloadResult(page);
    const clean = await PDFDocument.load(result.bytes);
    expect(clean.getPages().map(p => p.getSize())).toEqual([
      {width: 300, height: 400}, {width: 400, height: 500}
    ]);
  });
});
