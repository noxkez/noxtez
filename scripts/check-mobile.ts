import { chromium } from "@playwright/test";
import { studioTools } from "../src/lib/directory/studio";

async function checkMobile() {
  const browser = await chromium.launch({
    channel:process.env.E2E_BROWSER_CHANNEL || (process.platform==="win32" ? "msedge" : undefined)
  });
  const problems: string[] = [];
  try {
    const page = await browser.newPage({viewport:{width:320,height:720},hasTouch:true,isMobile:true});
    const routes = ["/settings","/recent","/saved",...studioTools.map(t=>"/tools/"+t.id)];
    for (const path of routes) {
      const response = await page.goto("http://127.0.0.1:3000"+path);
      if(!response?.ok()) throw new Error("Failed to open "+path);
      await page.locator(path.startsWith("/tools/")?".visual-studio":"main h1").first().waitFor();
      if(studioTools.some(t=>["games","life","code"].includes(t.studio??"")&&path==="/tools/"+t.id))await page.locator(".visual-studio .lab").first().waitFor();
      await page.evaluate(()=>document.fonts.ready);
      const width=await page.evaluate(()=>document.documentElement.scrollWidth);
      if(width>320) {
        problems.push(path+" ("+width+"px)");
        await page.screenshot({path:"test-results/mobile-"+path.split("/").at(-1)+".png",fullPage:true, animations:"disabled"});
      }
    }
    console.log(routes.length-problems.length,"of",routes.length,"initial layouts fit 320px.");
    if(problems.length)throw new Error("Overflow: "+problems.join(", "));
  } finally {
    await browser.close();
  }
}
checkMobile().catch(error=>{console.error(error);process.exitCode=1;});

