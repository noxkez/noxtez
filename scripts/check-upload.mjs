import {chromium} from "@playwright/test";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
const browser=await chromium.launch({
  channel:process.env.E2E_BROWSER_CHANNEL || (process.platform==="win32"?"msedge":undefined),
});
try {
  await mkdir("preview",{recursive:true});
  for (const width of [375,1366]) {
    const page=await browser.newPage({viewport:{width,height:800},colorScheme:"dark",hasTouch:width<600});
    await page.goto("http://127.0.0.1:3000");
    const sample=await page.evaluate(()=>{
      const c=document.createElement("canvas");c.width=430;c.height=290;
      const ctx=c.getContext("2d");
      const fill=ctx.createLinearGradient(0,0,c.width,c.height);
      fill.addColorStop(0,"#4a1dbf");fill.addColorStop(1,"#099f93");
      ctx.fillStyle=fill;ctx.fillRect(0,0,c.width,c.height);
      return c.toDataURL("image/webp").split(",")[1];
    });
    await page.getByLabel("Choose files",{exact:true}).setInputFiles({name:"Studio photo.webp",mimeType:"image/webp",buffer:Buffer.from(sample,"base64")});
    const actions=page.locator(".drop-matches button");
    await actions.first().waitFor();
    assert.equal(await actions.count(),18);
    assert.equal(await page.locator(".drop-matches button svg").count(),18);
    const dims=await page.locator(".drop-filled").evaluate(node=>[node.scrollHeight-node.clientHeight,document.documentElement.scrollWidth-innerWidth]);
    assert.deepEqual(dims,[0,0]);
    if(width<600)await page.screenshot({path:"preview/mobile-upload.png"});
    const more=page.getByRole("button",{name:/^Show all \d+ tools$/});
    if(await more.isVisible())await more.click();
    await page.getByRole("button",{name:"Remove Image Metadata",exact:true}).click();
    await page.getByRole("button",{name:"Download PNG"}).waitFor();
    assert.equal(await page.evaluate(()=>scrollY),0);
    const top=await page.locator(".visual-studio").evaluate(n=>n.getBoundingClientRect().top);
    assert.ok(top<205);
    const download=page.waitForEvent("download");
    await page.getByRole("button",{name:"Download PNG"}).click();
    assert.match((await download).suggestedFilename(),/\.png$/);
    console.log(width,"px · all 18 icons visible · editor begins at",Math.round(top),"px · file retained on navigation · PNG downloaded");
    await page.close();
  }
} finally {await browser.close()}

