import {expect,test} from "@playwright/test";
import {PDFDocument} from "pdf-lib";

test("tray loads the actual local raster, revokes it on removal, and keeps PDF inert",async({page})=>{
  await page.addInitScript(()=>{
    const revoke=URL.revokeObjectURL.bind(URL);
    const revoked:string[]=[];
    Object.defineProperty(window,"__trayRevoked",{value:revoked});
    URL.revokeObjectURL=function(url){revoked.push(url);revoke(url);};
  });
  await page.setViewportSize({width:390,height:844});
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
  const picker=page.getByLabel("Choose files",{exact:true});
  const png=await page.evaluate(()=>{
    const canvas=document.createElement("canvas");
    canvas.width=23;
    canvas.height=17;
    const context=canvas.getContext("2d")!;
    context.fillStyle="#7856db";
    context.fillRect(0,0,23,17);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await picker.setInputFiles({name:"thumbnail.png",mimeType:"image/png",buffer:Buffer.from(png,"base64")});
  const preview=page.getByTestId("tray-file-preview");
  const image=preview.locator("img");
  await expect(image).toHaveAttribute("src",/^blob:/);
  await expect.poll(()=>image.evaluate(el=>(el as HTMLImageElement).naturalWidth)).toBe(23);
  const url=await image.getAttribute("src");
  await page.getByRole("button",{name:"Remove thumbnail.png",exact:true}).click();
  await expect(preview).toHaveCount(0);
  await expect.poll(()=>page.evaluate(href=>(window as unknown as {__trayRevoked:string[]}).__trayRevoked.includes(href!),url)).toBe(true);
  const pdf=await PDFDocument.create();
  pdf.addPage();
  await picker.setInputFiles({name:"metadata.pdf",mimeType:"application/pdf",buffer:Buffer.from(await pdf.save())});
  await expect(page.getByText(/PDF 1\.7 ·/)).toBeVisible();
  await expect(preview).toBeVisible();
  const documentPreview=page.getByTestId("document-file-preview");
  await expect(documentPreview.getByRole("img",{name:"First page of the selected PDF"})).toBeVisible();
  await expect(documentPreview.locator("iframe,embed,object")).toHaveCount(0);
});
