import { test, expect, type Page } from "@playwright/test";
import { PDFDocument, PDFName, PDFDict } from "pdf-lib";
import { readFile } from "node:fs/promises";
import { listItems } from "../../src/components/studio/pdf-actions";
import { studioTools } from "../../src/lib/directory/studio";
test.describe.configure({ timeout: 210000 });
async function makeImage(page: Page) {
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 1200;
    c.height = 460;
    const x = c.getContext("2d")!;
    x.fillStyle = "white";
    x.fillRect(0, 0, 1200, 460);
    x.fillStyle = "black";
    x.font = "bold 76px Arial";
    x.fillText("SAMPLE DOCUMENT", 70, 160);
    x.fillText("Local text search", 70, 280);
    return c.toDataURL().split(",")[1];
  });
  return { name: "example.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") };
}
async function fixture(page: Page, scan = false) {
  const doc = await PDFDocument.create();
  const p = doc.addPage(scan ? [600, 230] : [380, 500]);
  if (scan)
    p.drawImage(await doc.embedPng((await makeImage(page)).buffer), { x: 0, y: 0, width: 600, height: 230 });
  else p.drawText("First line", { x: 50, y: 260, size: 26 });
  return { name: "report.pdf", mimeType: "application/pdf", buffer: Buffer.from(await doc.save()) };
}
async function ready(page: Page) {
  const editor = page.locator(".pdf-editor");
  await expect(editor).toHaveAttribute("aria-busy", "false", { timeout: 45000 });
  const err = await editor.locator("[role=alert]").allTextContents();
  expect(err).toEqual([]);
}
async function open(page: Page, id: string, scan = false) {
  await page.goto("/tools/" + id);
  await page.getByLabel("Open local file").setInputFiles(await fixture(page, scan));
  await ready(page);
  return page.locator(".pdf-editor");
}
async function exported(page: Page) {
  await ready(page);
  const saving = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF", exact: true }).click();
  return PDFDocument.load(await readFile(await (await saving).path()));
}
async function drag(page: Page) {
  const canvas = page.locator(".page-frame canvas");
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.55, { steps: 6 });
  await page.mouse.up();
  await ready(page);
}
test("direct text changes, undo, delete and combined editing", async ({ page }) => {
  const s = await open(page, "pdf-text-editor");
  await expect(s.getByLabel("Replacement")).toHaveValue("First line");
  await s.getByLabel("Replacement").fill("Revised text");
  await s.getByText("Replace text", { exact: true }).click();
  await ready(page);
  await expect(s.getByLabel("Replacement")).toHaveValue("Revised text");
  await s.getByText("Delete text", { exact: true }).click();
  await ready(page);
  await expect(s.getByText(/No editable page text/)).toBeVisible();
  await s.getByText("Undo", { exact: true }).click();
  await ready(page);
  await expect(s.getByLabel("Replacement")).toHaveValue("Revised text");
  await s.getByLabel("Editing tool").selectOption("Add text");
  await ready(page);
  await s.locator("canvas").click({ position: { x: 30, y: 50 } });
  expect((await exported(page)).getPageCount()).toBe(1);
  await open(page, "pdf-editor");
  await page.locator(".pdf-editor canvas").click();
  expect((await exported(page)).getPageCount()).toBe(1);
});
test("PDF annotations, handwritten strokes, whiteout and logo export", async ({ page }) => {
  const s = await open(page, "pdf-annotate");
  for (const k of ["Highlight", "Underline", "StrikeOut", "Note"]) {
    await s.getByLabel("Editing tool").selectOption(k);
    await ready(page);
    if (k === "Note") {
      await s.getByLabel("Comment").fill("Review");
      await s.locator("canvas").click();
      await ready(page);
    } else await drag(page);
  }
  const doc = await exported(page),
    a = doc.getPage(0).node.Annots()!;
  expect(a.size()).toBe(4);
  expect(a.lookup(3, PDFDict).lookup(PDFName.of("Subtype"))).toBe(PDFName.of("Text"));
  for (const id of ["pdf-logo", "pdf-whiteout", "pdf-shapes"]) {
    await open(page, id);
    if (id === "pdf-logo") {
      await s.getByLabel("Logo or image").setInputFiles(await makeImage(page));
      await expect(s.getByAltText("Selected logo")).toBeVisible();
    }
    await drag(page);
    if (id === "pdf-shapes")
      for (const k of ["Line", "Arrow", "Box"]) {
        await s.getByLabel("Editing tool").selectOption(k);
        await drag(page);
      }
    expect((await exported(page)).getPageCount()).toBe(1);
  }
});
test("PDF bookmarks and URI links survive add, edit and removal", async ({ page }) => {
  for (const book of [true, false]) {
    const s = await open(page, book ? "pdf-bookmarks" : "pdf-links");
    const input = s.getByLabel(book ? "Bookmark title" : "Web address");
    await input.fill(book ? "First" : "https://example.com/test");
    if (book) await s.getByText("Add bookmark").click();
    else await drag(page);
    expect(listItems(await exported(page), 0, book)).toHaveLength(1);
    const entries = s.getByLabel(book ? "Document outline" : "Links on this page");
    await entries.selectOption({ index: 1 });
    const value = book ? "Contents" : "https://example.com/new";
    await input.fill(value);
    await s.getByText(book ? "Rename bookmark" : "Update link").click();
    expect(listItems(await exported(page), 0, book)[0].label).toBe(value);
    await entries.selectOption({ index: 1 });
    await s.getByText(book ? "Remove branch" : "Remove link").click();
    expect(listItems(await exported(page), 0, book)).toHaveLength(0);
  }
});
test("local OCR makes a scanned PDF searchable without sending it off site", async ({ page }) => {
  const external: string[] = [];
  page.on("request", (r) => {
    if (/^https?:/.test(r.url()) && !r.url().startsWith("http://127.0.0.1:")) external.push(r.url());
  });
  const s = await open(page, "pdf-ocr", true);
  await s.getByText("Recognize English text").click();
  await ready(page);
  const result = await exported(page);
  await page.goto("/tools/pdf-to-text");
  await page
    .getByLabel("Open local file")
    .setInputFiles({
      name: "searchable.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await result.save()),
    });
  await expect(page.getByLabel("Extracted text")).toHaveValue(/sample/i);
  expect(external).toEqual([]);
});
test("all code tools run on their own samples", async ({ page }) => {
  for (const item of studioTools.filter((t) => t.studio === "code")) {
    await page.goto("/tools/" + item.id);
    await page.getByRole("button", { name: "Run tool" }).click();
    const s = page.locator(".lab");
    await expect(s.locator(".answer, [role=alert]").filter({ hasText: /\S/ })).toHaveCount(1);
    expect(await s.locator("[role=alert]").allTextContents(), item.id).toEqual([]);
    await expect(s.locator(".answer"), item.id).not.toBeEmpty();
  }
});
