import {expect,test} from "@playwright/test";

test("tool reload keeps the deep link and only restores an enabled text draft",async({page})=>{
  await page.goto("/tools/json-format");
  const source=page.getByRole("textbox",{name:"Source text"});
  const draft=page.getByRole("checkbox",{name:"Keep a browser copy for this tool"});
  await source.fill('{"private":"not saved by default"}');
  await page.reload();
  await expect(page).toHaveURL(/\/tools\/json-format$/);
  await expect(source).toHaveValue("");
  await draft.click();
  await expect(draft).toBeChecked();
  await source.fill('{"resume":42}');
  await expect(page.getByText("Browser copy saved on this device.")).toBeVisible();
  await page.reload();
  await expect(source).toHaveValue('{"resume":42}');
  await expect(draft).toBeChecked();
  await page.getByRole("button",{name:"Run tool"}).click();
  await expect(page.getByText("Processing complete.")).toBeVisible();
  await draft.click();
  await expect(draft).not.toBeChecked();
  await page.reload();
  await expect(source).toHaveValue("");
});

test("a real image above 2 MB opens and only restores when local copies are enabled",async({page})=>{
  await page.goto("/tools/photo-editor");
  const base64=await page.evaluate(()=>{
    const canvas=document.createElement("canvas");
    canvas.width=canvas.height=1024;
    const ctx=canvas.getContext("2d")!;
    const pixels=ctx.createImageData(canvas.width,canvas.height);
    const random=new Uint8Array(1024*4);
    for(let row=0;row<1024;row++){
      crypto.getRandomValues(random);
      for(let col=0;col<1024;col++)random[col*4+3]=255;
      pixels.data.set(random,row*1024*4);
    }
    ctx.putImageData(pixels,0,0);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const buffer=Buffer.from(base64,"base64");
  expect(buffer.length).toBeGreaterThan(2_000_000);
  expect(buffer.length).toBeLessThan(25_000_000);
  const picker=page.getByLabel("Open local file");
  const fixture={name:"large-resume-photo.png",mimeType:"image/png",buffer};
  await picker.setInputFiles(fixture);
  await expect(page.getByText("large-resume-photo.png")).toBeVisible();
  await expect(page.getByLabel("Photo preview")).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(/\/tools\/photo-editor$/);
  await expect(page.getByText("large-resume-photo.png")).toHaveCount(0);
  await page.evaluate(()=>{
    localStorage.setItem("noxtez:history","1");
    localStorage.setItem("noxtez:copies","1");
  });
  await picker.setInputFiles(fixture);
  await expect(page.getByText("large-resume-photo.png")).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(/\/tools\/photo-editor$/);
  await expect(page.getByText("large-resume-photo.png")).toBeVisible();
  await expect(page.getByLabel("Photo preview")).toBeVisible();
  await page.getByRole("button",{name:"Clear",exact:true}).click();
  await expect.poll(async()=>page.evaluate(async()=>{
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{
      const open=indexedDB.open("noxtez-workspace-drafts",1);open.onsuccess=()=>resolve(open.result);open.onerror=reject;
    });
    try{return await new Promise<number>((resolve,reject)=>{
      const count=db.transaction("files","readonly").objectStore("files").count();count.onsuccess=()=>resolve(count.result);count.onerror=reject;
    });}finally{db.close();}
  })).toBe(0);
  await page.reload();
  await expect(page.getByText("large-resume-photo.png")).toHaveCount(0);
});
