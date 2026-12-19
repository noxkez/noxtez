import { expect, test, type Page } from "@playwright/test";

const tabKey="noxtez:coffee-next-in-tab:v1";
const globalKey="noxtez:coffee-next-across-tabs:v1";
const halfHour=30*60_000;
const today=new Date();
today.setUTCHours(12,0,0,0);
const clockStart=Number(today);

function panel(page:Page) {return page.getByRole("dialog",{name:"A note from the creator"});}
async function ready(page:Page) {
  await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
}
async function due(page:Page){
  await expect.poll(()=>page.evaluate(key=>Number(sessionStorage.getItem(key)),tabKey)).toBeGreaterThan(0);
  return page.evaluate(key=>Number(sessionStorage.getItem(key)),tabKey);
}
async function advanceTo(page:Page,time:number){
  const now=await page.evaluate(()=>Date.now());
  await page.clock.fastForward(Math.max(0,time-now));
}

test("shows a native panel after one minute, then no sooner than thirty minutes after it showed",async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  const requests:string[]=[];
  await page.route("https://buymeacoffee.com/**",route=>{
    requests.push(route.request().url());
    return route.fulfill({contentType:"text/html",body:"<p>Mock official checkout</p>"});
  });
  await page.clock.install({time:clockStart});
  await page.clock.pauseAt(clockStart+5_000);
  await page.goto("/");
  await ready(page);
  const first=await due(page);
  expect(first-await page.evaluate(()=>Date.now())).toBe(60_000);
  await advanceTo(page,first-1000);
  await expect(panel(page)).not.toBeVisible();
  expect(requests).toEqual([]);
  await advanceTo(page,first);
  await expect(panel(page)).toBeVisible();
  await expect(panel(page).getByText("I love building whatever comes to my mind - from useful tools and websites to apps and experiments. Some ideas succeed, some don't, but I enjoy creating and sharing them with everyone.",{exact:true})).toBeVisible();
  await expect(panel(page).getByText("If something I've built has helped you, made your day easier, or saved you some time, consider buying me a coffee. Your support helps me keep building more free projects and bringing new ideas to life",{exact:true})).toBeVisible();
  await expect(page.locator('iframe[title="Buy Me a Coffee"]')).toHaveCount(0);
  expect(requests).toEqual([]);
  await panel(page).getByRole("button",{name:"Maybe later"}).click();
  await expect(panel(page)).not.toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  await page.locator("body").click({position:{x:5,y:400}});
  const second=await due(page);
  expect(second-first).toBe(halfHour);
  await advanceTo(page,second-1000);
  await expect(panel(page)).not.toBeVisible();
  await advanceTo(page,second);
  await expect(panel(page)).toBeVisible();
  await expect(panel(page).getByRole("link",{name:"Buy me a coffee",exact:true})).toHaveAttribute("href","https://buymeacoffee.com/noxkez");
  await expect(panel(page).locator("iframe")).toHaveCount(0);
  expect(requests).toEqual([]);
});

test("retains the deadline across refresh and defers on editors and Home with a file",async({page})=>{
  await page.clock.install({time:clockStart});
  await page.clock.pauseAt(clockStart+5_000);
  await page.goto("/workbench");
  await ready(page);
  const first=await due(page);
  await advanceTo(page,first+10_000);
  await expect(panel(page)).not.toBeVisible();
  await page.reload();
  await ready(page);
  expect(await due(page)).toBe(first);
  await page.goto("/");
  await ready(page);
  await page.getByLabel("Choose files",{exact:true}).setInputFiles({name:"idle.csv",mimeType:"text/csv",buffer:Buffer.from("a,b\n1,2")});
  await expect(page.getByText("idle.csv",{exact:true})).toBeVisible();
  await advanceTo(page,first+90_000);
  await expect(panel(page)).not.toBeVisible();
  await page.getByRole("button",{name:"Clear tray",exact:true}).click();
  await expect(page.getByText("idle.csv",{exact:true})).toHaveCount(0);
  await advanceTo(page,first+150_000);
  await expect(panel(page)).toBeVisible();
  await expect(panel(page).locator("iframe")).toHaveCount(0);
});

test("shared cooldown suppresses the prompt and malformed storage fails quiet",async({page})=>{
  await page.clock.install({time:clockStart});
  await page.clock.pauseAt(clockStart+5_000);
  await page.goto("/");
  await ready(page);
  const first=await due(page);
  const reserved=await page.evaluate(([key,interval])=>{
    const next=Date.now()+Number(interval);
    localStorage.setItem(String(key),String(next));
    return next;
  },[globalKey,halfHour] as const);
  await advanceTo(page,first);
  await expect(panel(page)).not.toBeVisible();
  await advanceTo(page,reserved-1000);
  await expect(panel(page)).not.toBeVisible();
  await page.evaluate(key=>localStorage.setItem(key,"invalid value"),globalKey);
  await advanceTo(page,reserved+halfHour);
  await expect(panel(page)).not.toBeVisible();
  await expect(page.getByRole("banner").getByRole("button",{name:"Buy me a coffee"})).toBeVisible();
});

test("the automatic phone prompt stays link-only and makes no provider request",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const requests:string[]=[];
  await page.route("https://buymeacoffee.com/**",route=>{requests.push(route.request().url());return route.abort();});
  await page.clock.install({time:clockStart});
  await page.clock.pauseAt(clockStart+5_000);
  await page.goto("/");
  await ready(page);
  const first=await due(page);
  await advanceTo(page,first-1000);
  await expect(panel(page)).not.toBeVisible();
  await advanceTo(page,first);
  await expect(panel(page)).toBeVisible();
  await expect(panel(page).getByRole("link",{name:"Buy me a coffee",exact:true})).toHaveAttribute("href","https://buymeacoffee.com/noxkez");
  await expect(panel(page).getByRole("button",{name:"Open official checkout"})).toHaveCount(0);
  await expect(panel(page).locator("iframe")).toHaveCount(0);
  expect(requests).toEqual([]);
  await panel(page).getByRole("button",{name:"Maybe later"}).click();
  await expect(panel(page)).not.toBeVisible();
});

test("the support reminder waits while Tez chat is open",async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.clock.install({time:clockStart});
  await page.clock.pauseAt(clockStart+5_000);
  await page.goto("/");
  await ready(page);
  const first=await due(page);
  await page.getByRole("button",{name:"Ask Tez",exact:true}).click();
  const tez=page.getByRole("dialog",{name:"Tez assistant"});
  await expect(tez).toBeVisible();
  await advanceTo(page,first+5_000);
  await expect(panel(page)).not.toBeVisible();
  await tez.getByRole("button",{name:"Close Tez",exact:true}).click();
  await expect(tez).not.toBeVisible();
  await page.evaluate(()=>{if(document.activeElement instanceof HTMLElement)document.activeElement.blur();});
  await advanceTo(page,first+55_000);
  await expect(panel(page)).toBeVisible();
  await expect(panel(page).locator("iframe")).toHaveCount(0);
});
