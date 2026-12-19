import {expect,test,type Page} from "@playwright/test";
import {PDFDocument} from "pdf-lib";

test.use({viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});
const recovery=(page:Page)=>page.getByRole("checkbox",{name:"Keep this file and supported edits on this device"});
async function waitForChooser(page:Page,label:string){
  await page.waitForFunction(label=>[...document.querySelectorAll('input[type="file"]')]
    .some(input=>input.getAttribute("aria-label")===label&&Object.keys(input).some(key=>key.startsWith("__reactProps$"))),label);
}
async function openFromHome(page:Page,fixture:{name:string;mimeType:string;buffer:Buffer},suggestion:string,slug:string){
  await waitForChooser(page,"Choose files");
  await page.getByLabel("Choose files",{exact:true}).setInputFiles(fixture);
  await page.getByRole("group",{name:"Tools for "+fixture.name}).getByRole("button",{name:suggestion,exact:true}).click();
  await page.waitForURL("**/tools/"+slug,{timeout:30000});
  await expect(page.getByText(fixture.name,{exact:true})).toBeVisible();
}
async function pngFixture(page:Page){
  const base64=await page.evaluate(()=>{
    const canvas=document.createElement("canvas");canvas.width=320;canvas.height=120;
    const ctx=canvas.getContext("2d")!;ctx.fillStyle="red";ctx.fillRect(0,0,320,120);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  return {name:"inline-photo.png",mimeType:"image/png",buffer:Buffer.from(base64,"base64")};
}

test("Phone Home to Photo Editor restores the active file; a new tab needs a saved copy",async({page,context})=>{
  await page.goto("/");
  const fixture=await pngFixture(page);
  await openFromHome(page,fixture,"Photo Editor","photo-editor");
  await expect(recovery(page)).not.toBeChecked();
  await expect(page.getByRole("checkbox",{name:/legacy tab/i})).toHaveCount(0);
  await page.reload();
  await expect(page).toHaveURL(/\/tools\/photo-editor$/);
  await waitForChooser(page,"Open local file");
  await expect(page.getByText(fixture.name,{exact:true})).toBeVisible();
  await expect(recovery(page)).not.toBeChecked();
  const fresh=await context.newPage();
  await fresh.goto("/tools/photo-editor");
  await waitForChooser(fresh,"Open local file");
  await expect(fresh.getByText(fixture.name,{exact:true})).toHaveCount(0);
  await fresh.close();

  await recovery(page).click();
  await expect(recovery(page)).toBeChecked();
  expect(await page.evaluate(()=>[localStorage.getItem("noxtez:history"),localStorage.getItem("noxtez:copies")])).toEqual([null,null]);
  await page.reload();
  await expect(page.getByText(fixture.name,{exact:true})).toBeVisible();
  await expect(recovery(page)).toBeChecked();
  const other=await context.newPage();
  await other.goto("/tools/photo-editor");
  await expect(other.getByText(fixture.name,{exact:true})).toBeVisible();
  await other.close();
});

test("A pre-existing tab-only Photo copy restores without upgrading; removal forgets it",async({page,context})=>{
  await page.goto("/tools/photo-editor");
  const fixture=await pngFixture(page);
  await page.evaluate(async data=>{
    const tabId=crypto.randomUUID(),revision=crypto.randomUUID();
    sessionStorage.setItem("noxtez:workspace-tab",tabId);
    sessionStorage.setItem("noxtez:tool-draft:studio:"+revision,JSON.stringify({text:JSON.stringify({values:[104]}),values:{}}));
    const png=Uint8Array.from(atob(data.base64),c=>c.charCodeAt(0));
    const file=new File([png],data.name,{type:"image/png"});
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{
      const req=indexedDB.open("noxtez-workspace-drafts",1);
      req.onupgradeneeded=()=>req.result.createObjectStore("files",{keyPath:"key"});
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
    try{
      await new Promise<void>((resolve,reject)=>{
        const tx=db.transaction("files","readwrite");
        tx.objectStore("files").put({key:tabId,tool:"photo-editor",time:Date.now(),files:[file],revision,consent:"tab"});
        tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);
      });
    }finally{db.close();}
  },{base64:fixture.buffer.toString("base64"),name:fixture.name});
  await page.reload();
  await expect(page.getByText(fixture.name,{exact:true})).toBeVisible();
  const legacy=page.getByRole("checkbox",{name:"Legacy tab copy enabled"});
  await expect(legacy).toBeChecked();
  await expect(recovery(page)).not.toBeChecked();

  const other=await context.newPage();
  await other.goto("/tools/photo-editor");
  await waitForChooser(other,"Open local file");
  await expect(other.getByText(fixture.name,{exact:true})).toHaveCount(0);
  await other.close();
  await legacy.click();
  await expect(legacy).toHaveCount(0);
  await expect(page.getByText(fixture.name,{exact:true})).toBeVisible();
  await page.reload();
  await waitForChooser(page,"Open local file");
  await expect(page.getByText(fixture.name,{exact:true})).toHaveCount(0);
});

test("Phone Home to PDF Editor restores a device copy; Clear removes it",async({page})=>{
  await page.goto("/");
  const doc=await PDFDocument.create();
  doc.addPage([320,460]).drawText("Synthetic source",{x:35,y:140});
  const fixture={name:"inline-pdf.pdf",mimeType:"application/pdf",buffer:Buffer.from(await doc.save())};
  await openFromHome(page,fixture,"PDF Editor","pdf-editor");
  await page.reload();
  await expect(page).toHaveURL(/\/tools\/pdf-editor$/);
  await expect(page.getByText(fixture.name,{exact:true})).toBeVisible();
  await expect(recovery(page)).not.toBeChecked();
  await recovery(page).click();
  await expect(recovery(page)).toBeChecked();
  await page.reload();
  await expect(page).toHaveURL(/\/tools\/pdf-editor$/);
  await expect(recovery(page)).toBeChecked();
  await page.getByRole("button",{name:"Clear",exact:true}).click();
  await expect(page.getByText(fixture.name,{exact:true})).toHaveCount(0);
  await page.reload();
  await waitForChooser(page,"Open local file");
  await expect(page.getByText(fixture.name,{exact:true})).toHaveCount(0);
});
