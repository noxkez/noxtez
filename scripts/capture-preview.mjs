import { chromium } from "@playwright/test";
import { PDFDocument,rgb } from "pdf-lib";
import { mkdir } from "node:fs/promises";

// Keep the visuals reproducible using the running local app and a clean profile.
const origin = "http://127.0.0.1:3000";
await mkdir("preview", {recursive:true});
const browser = await chromium.launch({
  channel:process.env.E2E_BROWSER_CHANNEL || (process.platform === "win32" ? "msedge" : undefined)
});
try {
  for (const [name,width,height,colorScheme,path] of [
    ["white",1440,1000,"light","/"],
    ["black",1366,890,"dark","/"],
    ["mobile",390,940,"light","/"],
    ["picker",1366,960,"dark","/tools/hex-color-picker"],
    ["upload",1366,840,"dark","/"],["pdf",1440,880,"light","/tools/pdf-editor"],
    ["mobile-pdf",375,800,"dark","/tools/pdf-text-editor"],["settings",1280,900,"light","/settings"],["merge",1366,768,"light","/tools/pdf-merge"]
  ]) {
    const page = await browser.newPage({viewport:{width,height},colorScheme});
    const response = await page.goto(origin+path);
    if (!response?.ok()) throw new Error("Could not load "+path);
    await page.locator(path==="/" ? ".quick-grid" : "main h1").first().waitFor();
    if (name==="upload") {
      const webp = await page.evaluate(()=>{const c=document.createElement("canvas");c.width=300;c.height=200;return c.toDataURL("image/webp").split(",")[1]});
      await page.getByLabel("Choose files",{exact:true}).setInputFiles({name:"Studio photo.webp",mimeType:"image/webp",buffer:Buffer.from(webp,"base64")});
      await page.locator(".match-action").first().waitFor();
    }
    if(name.endsWith("pdf")){
      const doc=await PDFDocument.create(),p=doc.addPage([570,760]);
      p.drawRectangle({x:0,y:610,width:570,height:150,color:rgb(.16,.1,.31)});
      p.drawText("Studio notebook",{x:40,y:675,size:36,color:rgb(1,1,1)});
      p.drawText("Project review",{x:40,y:540,size:28});
      p.drawText("1. Review the project scope",{x:40,y:475,size:18});
      p.drawText("2. Choose the final color palette",{x:40,y:430,size:18});
      p.drawText("3. Prepare the launch materials",{x:40,y:385,size:18});
      for(let i=0;i<4;i++)p.drawRectangle({x:40+i*108,y:190,width:98,height:105,color:[rgb(.46,.24,.85),rgb(.97,.42,.27),rgb(.13,.68,.68),rgb(.2,.42,.93)][i]});
      await page.getByLabel("Open local file").setInputFiles({name:"Studio notebook.pdf",mimeType:"application/pdf",buffer:Buffer.from(await doc.save())});
      await page.locator('.pdf-editor[aria-busy="false"]').waitFor();
    }
    if(name==="picker")await page.locator(".color-plane").waitFor();
    await page.evaluate(()=> document.fonts.ready);
    if (await page.evaluate(()=> document.documentElement.scrollWidth > innerWidth)) {
      throw new Error("Horizontal overflow on "+name);
    }
    await page.screenshot({path:"preview/"+name+".png",animations:"disabled"});
    console.log(name,await page.locator("body").evaluate(body=>getComputedStyle(body).backgroundColor));
    await page.close();
  }
} finally {
  await browser.close();
}

