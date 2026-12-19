import {expect,test,type Page} from "@playwright/test";
import {PDFDocument} from "pdf-lib";

const keep=(page:Page)=>page.getByRole("checkbox",{name:"Keep this file and supported edits on this device"});
async function draftText(page:Page,tool:string){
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

test("Photo adjustments survive a new tab and stale autosave cannot revive a cleared copy",async({page,context})=>{
  await page.goto("/tools/photo-editor");
  await page.locator("html[data-large]").waitFor();
  const base64=await page.evaluate(()=>{
    const canvas=document.createElement("canvas");canvas.width=320;canvas.height=120;
    const ctx=canvas.getContext("2d")!;ctx.fillStyle="red";ctx.fillRect(0,0,320,120);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.getByLabel("Open local file",{exact:true}).setInputFiles({name:"persistent-photo.png",mimeType:"image/png",buffer:Buffer.from(base64,"base64")});
  await keep(page).click();
  await expect(keep(page)).toBeChecked();
  const brightness=page.getByRole("slider",{name:"Brightness",exact:true});
  await brightness.focus();await brightness.press("ArrowRight");
  await expect(brightness).toHaveValue("101");
  await expect.poll(async()=>JSON.parse((await draftText(page,"photo-editor"))||"{}").values?.[0]).toBe(101);

  const other=await context.newPage();
  await other.goto("/tools/photo-editor");
  await expect(other.getByRole("slider",{name:"Brightness",exact:true})).toHaveValue("101");
  await expect(keep(other)).toBeChecked();
  await keep(other).click();
  await expect(keep(other)).not.toBeChecked();
  await expect(other.getByText("persistent-photo.png",{exact:true})).toBeVisible();
  await expect.poll(()=>draftText(other,"photo-editor")).toBeUndefined();

  await brightness.focus();await brightness.press("ArrowRight");
  await expect(page.getByText(/copy changed or was cleared in another tab/i)).toBeVisible();
  await expect.poll(()=>draftText(page,"photo-editor")).toBeUndefined();
  await other.reload();
  await other.locator("html[data-large]").waitFor();
  await expect(other.getByText("persistent-photo.png",{exact:true})).toHaveCount(0);
});

test("PDF Editor restores a supported annotation in a fresh tab",async({page,context})=>{
  await page.goto("/tools/pdf-editor");
  await page.locator("html[data-large]").waitFor();
  const doc=await PDFDocument.create();
  doc.addPage([340,460]).drawText("Synthetic persistent edit fixture",{x:35,y:160});
  await page.getByLabel("Open local file",{exact:true}).setInputFiles({name:"persistent-edit.pdf",mimeType:"application/pdf",buffer:Buffer.from(await doc.save())});
  await keep(page).click();
  await expect(keep(page)).toBeChecked();
  await page.locator(".pdf-editor[aria-busy='false']").waitFor();
  await page.getByLabel("New text").fill("Saved on this device");
  await page.getByLabel("PDF page preview",{exact:true}).click({position:{x:42,y:40}});
  await expect(page.getByText("Object added. Use Select objects to change it.")).toBeVisible();
  await expect.poll(()=>draftText(page,"pdf-editor")).toContain("Saved on this device");
  const other=await context.newPage();
  await other.goto("/tools/pdf-editor");
  await expect(keep(other)).toBeChecked();
  await other.locator(".pdf-editor[aria-busy='false']").waitFor();
  await other.getByLabel("Editing tool").selectOption("Select objects");
  await expect(other.getByRole("option",{name:/Saved on this device/})).toHaveCount(1);
});
