import {expect,test,type Page} from "@playwright/test";
import {PDFDocument} from "pdf-lib";

async function openStudio(page:Page,path:string){
  await page.goto(path);
  await page.locator("html[data-large]").waitFor();
}
async function studioText(page:Page,tool:string){
  return page.evaluate(async key=>{
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{
      const request=indexedDB.open("noxtez-tool-browser-drafts",1);
      request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
    });
    try{
      return await new Promise<string|undefined>((resolve,reject)=>{
        const request=db.transaction("drafts").objectStore("drafts").get(key);
        request.onsuccess=()=>resolve(request.result?.text);
        request.onerror=()=>reject(request.error);
      });
    }finally{db.close();}
  },tool);
}

async function photoFixture(page:Page){
  const png=await page.evaluate(()=>{
    const canvas=document.createElement("canvas");
    canvas.width=320;canvas.height=120;
    const ctx=canvas.getContext("2d")!;
    ctx.fillStyle="#d23";ctx.fillRect(0,0,160,120);
    ctx.fillStyle="#1a4";ctx.fillRect(160,0,160,120);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  return {name:"shapes.png",mimeType:"image/png",buffer:Buffer.from(png,"base64")};
}
async function pdfFixture(){
  const doc=await PDFDocument.create();
  doc.addPage([310,400]).drawText("First page",{x:30,y:100});
  doc.addPage([370,480]).drawText("Second page",{x:30,y:100});
  return {name:"two-pages.pdf",mimeType:"application/pdf",buffer:Buffer.from(await doc.save())};
}
async function readyPdf(page:Page){
  const canvas=page.getByLabel("PDF page preview",{exact:true});
  await expect(canvas).toBeVisible();
  await expect.poll(async()=>canvas.evaluate((element:HTMLCanvasElement)=>element.height)).toBeGreaterThan(150);
  return canvas;
}

test("Photo crop output resumes with the same file, never carries edits into replacement",async({page})=>{
  await openStudio(page,"/tools/image-crop");
  const fixture=await photoFixture(page);
  const picker=page.getByLabel("Open local file");
  await picker.setInputFiles(fixture);
  await expect(page.getByLabel("Photo preview")).toBeVisible();
  await expect(page.getByText("272 × 102 px")).toBeVisible();
  await page.getByRole("button",{name:"1:1",exact:true}).click();
  await expect(page.getByText("120 × 120 px")).toBeVisible();
  const opt=page.getByRole("checkbox",{name:"Keep this file and supported edits on this device"});
  await opt.click();
  await expect(opt).toBeChecked();
  // Wait for the pending IndexedDB write before reloading.
  await expect.poll(()=>studioText(page,"image-crop")).toContain("caption");
  await page.reload();
  await expect(page).toHaveURL(/\/tools\/image-crop$/);
  await expect(opt).toBeChecked();
  await expect(page.getByText("120 × 120 px")).toBeVisible();
  await picker.setInputFiles(fixture);
  await expect(opt).not.toBeChecked();
  await expect(page.getByText("272 × 102 px")).toBeVisible();
});

test("PDF editor restores a text mark and current page only until opting out",async({page})=>{
  await openStudio(page,"/tools/pdf-editor");
  await page.getByLabel("Open local file").setInputFiles(await pdfFixture());
  const canvas=await readyPdf(page);
  const opt=page.getByRole("checkbox",{name:"Keep this file and supported edits on this device"});
  await opt.click();
  await expect(opt).toBeChecked();
  const pagePicker=page.getByRole("combobox",{name:"Page number"});
  await pagePicker.selectOption("1");
  await expect(pagePicker).toHaveValue("1");
  await expect(page.locator(".pdf-editor")).toHaveAttribute("aria-busy","false");
  await page.getByLabel("New text").fill("Reviewed");
  await canvas.click({position:{x:45,y:45}});
  await expect(page.getByText("Object added. Use Select objects to change it.")).toBeVisible();
  await expect.poll(()=>studioText(page,"pdf-editor")).toContain("Reviewed");
  await page.reload();
  await expect(page).toHaveURL(/\/tools\/pdf-editor$/);
  await expect(opt).toBeChecked();
  await expect(pagePicker).toHaveValue("1");
  await expect(page.locator(".pdf-editor")).toHaveAttribute("aria-busy","false");
  await page.getByLabel("Editing tool").selectOption("Select objects");
  await expect(page.getByRole("option",{name:/Reviewed/})).toHaveCount(1);
  await expect(page.getByRole("button",{name:"Download PDF",exact:true})).toBeEnabled();
  await opt.click();
  await expect(opt).not.toBeChecked();
  await page.reload();
  await page.locator("html[data-large]").waitFor();
  await expect(pagePicker).toHaveCount(0);
  await page.getByLabel("Open local file",{exact:true}).setInputFiles(await pdfFixture());
  await expect(pagePicker).toHaveValue("0");
  await expect(page.locator(".pdf-editor")).toHaveAttribute("aria-busy","false");
  await page.getByLabel("Editing tool").selectOption("Select objects");
  await expect(page.getByText("No added objects on this page yet.")).toBeVisible();
});

test("PDF organizer retains order and rotation, but signature pixels are never retained",async({page})=>{
  await openStudio(page,"/tools/pdf-studio");
  await page.getByLabel("Open local file").setInputFiles(await pdfFixture());
  const order=page.locator(".page-thumbs");
  const opt=page.getByRole("checkbox",{name:"Keep this file and supported edits on this device"});
  await opt.click();
  await expect(opt).toBeChecked();
  await expect(order.getByText("Page 1",{exact:true})).toBeVisible();
  await order.getByRole("button",{name:"Later",exact:true}).first().click();
  await order.getByRole("button",{name:"Rotate",exact:true}).first().click();
  await expect(order.getByAltText("Original page 2")).toHaveAttribute("style",/rotate\(90deg\)/);
  await expect.poll(()=>studioText(page,"pdf-studio")).toContain('"r":90');
  await page.reload();
  await expect(order.locator("b").first()).toHaveText("Page 2");
  await expect(order.getByAltText("Original page 2")).toHaveAttribute("style",/rotate\(90deg\)/);

  await page.goto("/tools/pdf-sign");
  await page.getByLabel("Open local file").setInputFiles(await pdfFixture());
  const canvas=await readyPdf(page);
  await opt.click();
  await expect(opt).toBeChecked();
  const ink=await page.getByLabel("Draw your signature",{exact:true}).boundingBox();
  if(!ink)throw Error("Signature canvas unavailable");
  await page.mouse.move(ink.x+18,ink.y+25);
  await page.mouse.down();
  await page.mouse.move(ink.x+105,ink.y+48,{steps:6});
  await page.mouse.up();
  await canvas.click({position:{x:45,y:45}});
  await expect(page.getByRole("button",{name:"Undo mark (1)",exact:true})).toBeVisible();
  await expect.poll(()=>studioText(page,"pdf-sign")).not.toBeUndefined();
  expect(await studioText(page,"pdf-sign")).not.toContain("data:image");
  await page.reload();
  await expect(opt).toBeChecked();
  await expect(page.getByRole("button",{name:"Undo mark (0)",exact:true})).toBeDisabled();
});
