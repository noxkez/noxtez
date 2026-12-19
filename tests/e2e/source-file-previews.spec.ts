import {expect,test,devices} from "@playwright/test";
import {PDFDocument} from "pdf-lib";

test.use({...devices["Pixel 7"],serviceWorkers:"block"});

test("image resizer mounts a local source thumbnail automatically and revokes it when the file is removed",async({page})=>{
  await page.goto("/tools/image-resize");
  await page.locator("html[data-large]").waitFor();
  const png=await page.evaluate(()=>{
    const canvas=document.createElement("canvas");canvas.width=48;canvas.height=32;
    const ctx=canvas.getContext("2d")!;ctx.fillStyle="#18665a";ctx.fillRect(0,0,48,32);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.getByLabel("Open local file",{exact:true}).setInputFiles({name:"local-preview.png",mimeType:"image/png",buffer:Buffer.from(png,"base64")});
  const region=page.getByTestId("source-file-previews");
  const preview=region.getByTestId("tray-file-preview");
  await expect(region).toBeVisible();
  await expect(region.locator("summary")).toHaveCount(0);
  const image=preview.locator("img");
  await expect(image).toBeVisible();
  await expect.poll(()=>image.evaluate((node:HTMLImageElement)=>node.naturalWidth)).toBe(48);
  await expect(image).toHaveAttribute("src",/^blob:/);
  const url=(await image.getAttribute("src"))!;
  await page.getByRole("button",{name:"Remove local-preview.png",exact:true}).click();
  await expect(preview).toHaveCount(0);
  await expect.poll(()=>page.evaluate(async url=>{try{await fetch(url);return true;}catch{return false;}},url)).toBe(false);
});

test("a batch can switch one source preview at a time; PDF first-page preview loads automatically",async({page})=>{
  await page.goto("/tools/pdf-merge");
  await page.locator("html[data-large]").waitFor();
  const first=await PDFDocument.create();first.addPage();
  const second=await PDFDocument.create();second.addPage([321,654]);second.addPage();
  await page.getByLabel("Open local file",{exact:true}).setInputFiles([
    {name:"first.pdf",mimeType:"application/pdf",buffer:Buffer.from(await first.save())},
    {name:"second.pdf",mimeType:"application/pdf",buffer:Buffer.from(await second.save())},
  ]);
  const region=page.getByTestId("source-file-previews");
  await expect(region.locator("summary")).toHaveCount(0);
  const picker=region.getByLabel("Preview file");
  await expect(picker.locator("option")).toHaveText(["1. first.pdf","2. second.pdf"]);
  const image=region.getByRole("img",{name:"First page of the selected PDF"});
  await expect(image).toBeVisible();
  const original=await image.getAttribute("src");
  await picker.selectOption("1");
  await expect(picker).toHaveValue("1");
  await expect(region.getByTestId("tray-file-preview")).toHaveCount(1);
  await expect(image).toBeVisible();
  await expect(image).not.toHaveAttribute("src",original!);
  await expect(region.getByRole("button",{name:"Preview first page",exact:true})).toHaveCount(0);
  await expect(region.locator("iframe, embed, object, video")).toHaveCount(0);
});
