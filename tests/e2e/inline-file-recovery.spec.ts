import {expect,test,type Page} from "@playwright/test";
import {PDFDocument} from "pdf-lib";

test.use({viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});

async function waitForChooser(page:Page,label:string){
  await page.waitForFunction(label=>[...document.querySelectorAll('input[type="file"]')]
    .some(input=>input.getAttribute("aria-label")===label&&Object.keys(input).some(key=>key.startsWith("__reactProps$"))),label);
}
async function assertGlobalCopySettingsUnchanged(page:Page){
  expect(await page.evaluate(()=>["history","copies"].map(key=>localStorage.getItem("noxtez:"+key)))).toEqual([null,null]);
}
async function openFromHome(page:Page,fixture:{name:string;mimeType:string;buffer:Buffer},suggestion:string,slug:string){
  await waitForChooser(page,"Choose files");
  await page.getByLabel("Choose files",{exact:true}).setInputFiles(fixture);
  await page.getByRole("group",{name:"Tools for "+fixture.name}).getByRole("button",{name:suggestion,exact:true}).click();
  await page.waitForURL("**/tools/"+slug,{timeout:30000});
  await expect(page.getByText(fixture.name,{exact:true})).toBeVisible();
}
const recovery=(page:Page)=>page.getByRole("checkbox",{name:"Keep this file and edits through refresh"});
async function localFileDraftCount(page:Page){
  return page.evaluate(async()=>{
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{
      const open=indexedDB.open("noxtez-workspace-drafts",1);open.onsuccess=()=>resolve(open.result);open.onerror=()=>reject(open.error);
    });
    try{return await new Promise<number>((resolve,reject)=>{
      const req=db.transaction("files").objectStore("files").count();req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
    });}finally{db.close();}
  });
}

test("Home-suggested Photo Editor inline opt-in keeps only this file in this tab and Forget removes it",async({page,context})=>{
  await page.goto("/");
  await assertGlobalCopySettingsUnchanged(page);
  const png=await page.evaluate(()=>{
    const canvas=document.createElement("canvas");canvas.width=320;canvas.height=120;
    const ctx=canvas.getContext("2d")!;ctx.fillStyle="red";ctx.fillRect(0,0,320,120);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const fixture={name:"inline-photo.png",mimeType:"image/png",buffer:Buffer.from(png,"base64")};
  await openFromHome(page,fixture,"Photo Editor","photo-editor");
  await expect(recovery(page)).not.toBeChecked();
  await page.reload();
  await expect(page).toHaveURL(/\/tools\/photo-editor$/);
  await waitForChooser(page,"Open local file");
  await expect(page.getByText(fixture.name,{exact:true})).toHaveCount(0);

  await page.goto("/");
  await openFromHome(page,fixture,"Photo Editor","photo-editor");
  await recovery(page).click();
  await expect(recovery(page)).toBeChecked();
  const brightness=page.getByRole("slider",{name:"Brightness",exact:true});
  await brightness.focus();await brightness.press("ArrowRight");
  await expect(brightness).toHaveValue("101");
  await expect.poll(()=>page.evaluate(()=>Object.values(sessionStorage).some(v=>{
    try{return JSON.parse(JSON.parse(v).text).values?.[0]===101;}catch{return false;}
  }))).toBe(true);
  const other=await context.newPage();
  await other.goto("/tools/photo-editor");
  await waitForChooser(other,"Open local file");
  await expect(other.getByText(fixture.name,{exact:true})).toHaveCount(0);
  await other.getByLabel("Open local file",{exact:true}).setInputFiles({...fixture,name:"independent-tab.png"});
  await recovery(other).click();
  await expect(recovery(other)).toBeChecked();
  await expect.poll(()=>localFileDraftCount(other)).toBe(2);

  await page.reload();
  await expect(page).toHaveURL(/\/tools\/photo-editor$/);
  await expect(page.getByText(fixture.name,{exact:true})).toBeVisible();
  await expect(recovery(page)).toBeChecked();
  await expect(brightness).toHaveValue("101");
  await assertGlobalCopySettingsUnchanged(page);

  await recovery(page).click();
  await expect(recovery(page)).not.toBeChecked();
  await expect(page.getByText(fixture.name,{exact:true})).toBeVisible();
  await expect.poll(()=>localFileDraftCount(page)).toBe(1);
  await other.reload();
  await expect(other.getByText("independent-tab.png",{exact:true})).toBeVisible();
  await other.getByRole("button",{name:"Clear",exact:true}).click();
  await expect.poll(()=>localFileDraftCount(other)).toBe(0);
  await other.close();
  await page.reload();
  await waitForChooser(page,"Open local file");
  await expect(page.getByText(fixture.name,{exact:true})).toHaveCount(0);

  // Simulate a session older than its recovery window without waiting 12 hours.
  await page.getByLabel("Open local file",{exact:true}).setInputFiles(fixture);
  await recovery(page).click();
  await expect(recovery(page)).toBeChecked();
  await page.evaluate(async()=>{
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{
      const open=indexedDB.open("noxtez-workspace-drafts",1);open.onsuccess=()=>resolve(open.result);open.onerror=()=>reject(open.error);
    });
    try{
      await new Promise<void>((resolve,reject)=>{
        const tx=db.transaction("files","readwrite"),store=tx.objectStore("files"),rows=store.getAll();
        rows.onsuccess=()=>rows.result.forEach(record=>store.put({...record,time:Date.now()-13*60*60*1000}));
        tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);
      });
    }finally{db.close();}
  });
  await page.reload();
  await waitForChooser(page,"Open local file");
  await expect.poll(()=>localFileDraftCount(page)).toBe(0);
  await expect(page.getByText(fixture.name,{exact:true})).toHaveCount(0);
});

test("Home-suggested PDF annotation resumes without global copies and Clear removes the draft",async({page})=>{
  await page.goto("/");
  const doc=await PDFDocument.create();
  doc.addPage([320,460]).drawText("Synthetic source",{x:35,y:140});
  const fixture={name:"inline-pdf.pdf",mimeType:"application/pdf",buffer:Buffer.from(await doc.save())};
  await openFromHome(page,fixture,"PDF Editor","pdf-editor");
  await recovery(page).click();
  await expect(recovery(page)).toBeChecked();
  await page.locator(".pdf-editor[aria-busy='false']").waitFor();
  await page.getByLabel("New text").fill("Resumed from Home");
  await page.getByLabel("PDF page preview",{exact:true}).click({position:{x:40,y:40}});
  await expect(page.getByText("Object added. Use Select objects to change it.")).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>Object.values(sessionStorage).some(v=>v.includes("Resumed from Home")))).toBe(true);
  await page.reload();
  await expect(page).toHaveURL(/\/tools\/pdf-editor$/);
  await expect(recovery(page)).toBeChecked();
  await page.locator(".pdf-editor[aria-busy='false']").waitFor();
  await page.getByLabel("Editing tool").selectOption("Select objects");
  await expect(page.getByRole("option",{name:/Resumed from Home/})).toHaveCount(1);
  await assertGlobalCopySettingsUnchanged(page);
  await page.getByRole("button",{name:"Clear",exact:true}).click();
  await expect.poll(()=>localFileDraftCount(page)).toBe(0);
  await page.reload();
  await waitForChooser(page,"Open local file");
  await expect(page.getByText(fixture.name,{exact:true})).toHaveCount(0);
});
