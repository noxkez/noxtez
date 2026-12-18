import {workflowTools} from "../../src/lib/directory/workflows";
import {test,expect} from "@playwright/test";
import { daily } from "../../src/lib/directory/daily";
import { calculators } from "../../src/lib/directory/calculators";
import { operations } from "../../src/lib/operations";
import { getTool } from "../../src/lib/catalog";

test("new catalog samples work in the production browser worker",async({page})=>{
  test.setTimeout(150000);
  await page.addInitScript(()=>{
    window.Worker=class extends Worker{
      constructor(url:string|URL,opts?:WorkerOptions){
        super(url,opts);
        document.documentElement.dataset.engine=String(url);
        document.documentElement.dataset.workerOptions=JSON.stringify(opts??{});
      }
    };
  });
  await page.goto("/tools/tip");
  await page.getByRole("button",{name:"Run tool"}).click();
  await expect(page.locator(".tool-output-text")).toContainText("36 per person");
  const inputs=[...operations.keys(),...daily.map(t=>t.id),...calculators.map(t=>t.id)].map(id=>({id,text:getTool(id)!.sample??"",files:[],values:{}}));
  const problems=await page.evaluate(async list=>{
    const worker=new Worker(document.documentElement.dataset.engine!,JSON.parse(document.documentElement.dataset.workerOptions!));
    const failures:string[]=[];
    for(const job of list){
      const issue=await new Promise<string>(done=>{
        const timeout=setTimeout(()=>done("Worker timed out"),12000);
        const resolve=(value:string)=>{clearTimeout(timeout);done(value);};
        worker.onmessage=({data})=>resolve(data.error || (data.output?.text||data.output?.files?.[0]?.blob?.size ? "":"Empty result"));
        worker.onerror=e=>resolve(e.message || "Worker failure");
        worker.postMessage(job);
      });
      if(issue)failures.push(job.id+" "+issue);
      if(issue==="Worker timed out"||failures.length>12)break;
    }
    worker.terminate();return failures;
  },inputs);
  expect(problems).toEqual([]);
});

test("profile data controls and fixed community viewport",async({page})=>{
  await page.goto("/tools/json-format");
  await page.getByRole("button",{name:"Save tool"}).click();
  await page.getByRole("button",{name:"Profile and settings"}).click();
  await expect(page.getByRole("button",{name:"Upload photo"})).toBeVisible();
  await page.screenshot({path:"test-results/profile.png"});
  await page.getByRole("button",{name:"Data settings"}).click();
  await page.getByRole("button",{name:"Clear browser data"}).click();
  await Promise.all([page.waitForEvent("load"),page.getByRole("button",{name:"Confirm clear"}).click()]);
  await expect(page.getByRole("button",{name:"Save tool"})).toBeVisible();
  for(const width of [390,1280]){
    await page.setViewportSize({width,height:800});
    await page.goto("/community");
    await expect(page.getByRole("button",{name:"Join community"})).toBeVisible();
    await page.screenshot({path:"test-results/chat-"+width+".png"});
    const size=await page.evaluate(()=>[document.documentElement.scrollHeight,document.documentElement.scrollWidth]);
    expect(size[0]).toBeLessThanOrEqual(800);
    expect(size[1]).toBeLessThanOrEqual(width);
  }
});

test("directory, about, sponsorship and tool pages fit small screens",async({page})=>{
  await page.setViewportSize({width:360,height:760});
  await page.emulateMedia({colorScheme:"dark"});
  for (const path of ["/about","/contact","/tools","/tools/pdf-merge","/tools/geo-area","/tools/barcode-ean13"]){
    await page.goto(path);
    await expect(page.locator("main h1")).toBeVisible();
    if(path==="/tools")await expect(page.locator(".result-count")).toContainText((1008+workflowTools.length)+" tools");
    if(path==="/tools/barcode-ean13"){
      await page.getByRole("button",{name:"Use sample"}).click();
      await page.getByRole("button",{name:"Run tool"}).click();
      await expect(page.locator("img.result-preview")).toBeVisible();
    }
    const width=await page.evaluate(()=>document.documentElement.scrollWidth);
    expect(width,path).toBeLessThanOrEqual(360);
  }
});
