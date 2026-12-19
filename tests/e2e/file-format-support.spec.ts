import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { PDFDict, PDFDocument, PDFName } from "pdf-lib";

test("Images to PDF accepts and converts a mixed WebP and JPEG batch locally", async ({ page }) => {
  await page.goto("/tools/image-to-pdf");
  await expect(page.getByRole("heading", { name: "Images to PDF", exact: true })).toBeVisible();
  const input = page.getByLabel("Open local file");
  await expect(input).toHaveAttribute("accept", /\.jpeg/);
  await expect(input).toHaveAttribute("accept", /\.webp/);
  const images = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 90;
    canvas.height = 30;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "red";
    context.fillRect(5, 5, 40, 20);
    return ["image/webp", "image/jpeg"].map(type => canvas.toDataURL(type).split(",")[1]);
  });
  await input.setInputFiles([
    {name: "red.webp", mimeType: "image/webp", buffer: Buffer.from(images[0], "base64")},
    {name: "red.jpeg", mimeType: "image/jpeg", buffer: Buffer.from(images[1], "base64")},
  ]);
  await page.getByRole("button", { name: "Run tool" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /images\.pdf/ }).click({ timeout: 30000 });
  const pdf = await PDFDocument.load(await readFile((await (await download).path())!));
  expect(pdf.getPageCount()).toBe(2);
  for (const pdfPage of pdf.getPages()) {
    expect(pdfPage.node.Resources()?.lookupMaybe(PDFName.of("XObject"), PDFDict)?.keys()).toHaveLength(1);
  }
});
