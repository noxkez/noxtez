import {test,expect} from "@playwright/test";
import {readFile} from "node:fs/promises";
import {PDFDict,PDFDocument,PDFName,PDFString} from "pdf-lib";
import {invoiceField,invoiceLink,searchableFormPdf} from "../fixtures/pdf-compress";

test("Compress PDF defaults to a smaller interactive copy and requires opt-in to flatten",async({page})=>{
  const original=await searchableFormPdf();
  await page.goto("/tools/pdf-compress");
  const studio=page.locator(".visual-studio");
  await expect(async()=>{
    const [picker]=await Promise.all([
      page.waitForEvent("filechooser",{timeout:1500}),
      studio.getByRole("button",{name:"Choose a file",exact:true}).click({timeout:1500}),
    ]);
    await picker.setFiles({name:"invoice-form.pdf",mimeType:"application/pdf",buffer:Buffer.from(original)});
  }).toPass({timeout:20000});
  const flatten=studio.getByRole("checkbox",{name:"Flatten pages into images (lossy)"});
  await expect(flatten).not.toBeChecked();
  await expect(studio.getByText("JPEG quality",{exact:false})).toHaveCount(0);
  const download=page.waitForEvent("download");
  await studio.getByRole("button",{name:"Compress and save",exact:true}).click();
  const saved=await download;
  expect(saved.suggestedFilename()).toBe("pdf-compress.pdf");
  const bytes=await readFile(await saved.path());
  expect(bytes.length).toBeLessThan(original.length);
  await expect(studio.getByText(/Kept text, links and forms/)).toBeVisible();
  const doc=await PDFDocument.load(bytes);
  const annotation=doc.getPage(0).node.Annots()!.lookup(0,PDFDict);
  const action=annotation.lookup(PDFName.of("A"),PDFDict);
  expect(action.lookup(PDFName.of("URI"),PDFString).decodeText()).toBe(invoiceLink);
  expect(doc.getForm().getTextField(invoiceField).getText()).toBe("Approved by reviewer 1");
  await flatten.check();
  await expect(flatten).toHaveAccessibleDescription(/removes selectable text, links, interactive fields and digital signatures/i);
  await expect(studio.getByText("JPEG quality",{exact:false})).toBeVisible();
  await expect(studio.getByRole("button",{name:"Flatten and compress",exact:true})).toBeVisible();
  await flatten.uncheck();
  await expect(studio.getByRole("button",{name:"Compress and save",exact:true})).toBeVisible();
});
