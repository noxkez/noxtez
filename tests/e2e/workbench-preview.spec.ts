import {expect,test} from "@playwright/test";

test("mobile Workbench previews the original image automatically and restores the preview on refresh",async({page})=>{
  await page.setViewportSize({width:360,height:780});
  await page.goto("/workbench");
  await expect(page.getByRole("button",{name:"Choose a file",exact:true})).toBeEnabled();
  const image=await page.evaluate(()=>{
    const canvas=document.createElement("canvas");canvas.width=120;canvas.height=70;
    const context=canvas.getContext("2d")!;
    context.fillStyle="#6943ec";context.fillRect(0,0,120,70);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const input=page.locator('input[type="file"][aria-label="Choose a file"]');
  await input.setInputFiles({name:"preview-original.png",mimeType:"image/png",buffer:Buffer.from(image,"base64")});
  const accessory=page.getByRole("region",{name:"Original file preview"});
  await expect(accessory.getByRole("heading",{name:"Original file preview"})).toBeVisible();
  await expect(accessory.locator("summary")).toHaveCount(0);
  const thumbnail=accessory.getByTestId("tray-file-preview").locator("img");
  await expect(thumbnail).toBeVisible();
  await expect.poll(()=>thumbnail.evaluate((img:HTMLImageElement)=>img.naturalWidth)).toBe(120);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(361);
  await page.reload();
  await expect(thumbnail).toBeVisible();
  await expect.poll(()=>thumbnail.evaluate((img:HTMLImageElement)=>img.naturalWidth)).toBe(120);
  await expect(page.getByRole("button",{name:"Choose another file",exact:true})).toBeEnabled();
  await input.setInputFiles({name:"table-source.csv",mimeType:"text/csv",buffer:Buffer.from("id,label\n1,test")});
  await expect(page.getByRole("button",{name:"Trim spaces",exact:true})).toBeVisible();
  await expect(accessory).toHaveCount(1);
  await expect(accessory.locator("pre")).toContainText("1,test");
  await expect(accessory.locator("img")).toHaveCount(0);
});
