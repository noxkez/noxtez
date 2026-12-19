import { expect, test, type Page } from "@playwright/test";

const original = {name:"synthetic-retained.csv",mimeType:"text/csv",buffer:Buffer.from("id,value\n0001,example\n0002,")};
const alternate = {name:"synthetic-not-retained.csv",mimeType:"text/csv",buffer:Buffer.from("id,value\n0003,alternate")};
const button = (page:Page,name:string|RegExp) => page.getByRole("button",{name,exact:true});
const title = (page:Page,name:string) => page.getByRole("heading",{name,exact:true});
const input = (page:Page) => page.locator('input[type="file"][aria-label="Choose a file"]');
const fill = (page:Page) => page.getByLabel("Fill value",{exact:true});

async function pick(page:Page,file:typeof original) {
  await expect(button(page,/^Choose (?:a|another) file$/)).toBeEnabled();
  await input(page).setInputFiles(file);
  await expect(title(page,file.name)).toBeVisible();
}

test("only an explicitly saved Workbench copy survives reopening after days", async ({page,context}) => {
  const now=Date.now();
  await page.clock.setFixedTime(new Date(now));
  await page.goto("/workbench");
  await pick(page,original);
  await page.reload();
  await expect(page).toHaveURL(/\/workbench$/);
  await expect(button(page,"Choose a file")).toBeEnabled();
  await expect(title(page,original.name)).toHaveCount(0);

  await pick(page,original);
  await button(page,"Fill blank cells").click();
  await fill(page).fill("qa-private-fill-value-8a1e");
  await button(page,"Run steps").click();
  await expect(button(page,"Download result")).toBeVisible();
  await button(page,"Save browser copy").click();
  await expect(page.getByText("Saved a browser copy of this file and its step list.",{exact:true})).toBeVisible();
  const stored = await page.evaluate(async () => {
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{
      const open=indexedDB.open("noxtez-workbench-copy");
      open.onsuccess=()=>resolve(open.result);open.onerror=()=>reject(open.error);
    });
    try {
      const copy=await new Promise<{file:File;steps:unknown[]} & Record<string,unknown>>((resolve,reject)=>{
        const read=db.transaction("copies","readonly").objectStore("copies").get("current");
        read.onsuccess=()=>resolve(read.result);read.onerror=()=>reject(read.error);
      });
      return {keys:Object.keys(copy).sort(),steps:copy.steps,name:copy.file.name,text:await copy.file.text()};
    } finally {db.close();}
  });
  expect(stored).toEqual({
    keys:["file","planRevision","revision","steps"],
    steps:[{id:"csv-fill-blanks"}],name:original.name,text:original.buffer.toString("utf8")
  });

  await page.close();
  const reopened=await context.newPage();
  await reopened.clock.setFixedTime(new Date(now+7*24*60*60*1000));
  await reopened.goto("/workbench");
  await expect(title(reopened,original.name)).toBeVisible();
  await expect(fill(reopened)).toHaveValue("");
  await expect(button(reopened,"Download result")).toHaveCount(0);

  await pick(reopened,alternate);
  await expect(button(reopened,"Replace saved copy")).toBeVisible();
  await expect(button(reopened,"Open saved copy")).toBeVisible();
  await reopened.reload();
  await expect(title(reopened,original.name)).toBeVisible();
  await expect(title(reopened,alternate.name)).toHaveCount(0);

  await pick(reopened,alternate);
  await button(reopened,"Replace saved copy").click();
  await button(reopened,"Confirm replacement").click();
  await expect(reopened.getByText("Saved a browser copy of this file and its step list.",{exact:true})).toBeVisible();
  await reopened.reload();
  await expect(title(reopened,alternate.name)).toBeVisible();
  await expect(title(reopened,original.name)).toHaveCount(0);

  await button(reopened,"Forget saved copy").click();
  await expect(reopened.getByText("Saved browser copy forgotten.",{exact:true})).toBeVisible();
  await reopened.reload();
  await expect(button(reopened,"Choose a file")).toBeEnabled();
  await expect(title(reopened,alternate.name)).toHaveCount(0);
});

for (const [width,height,mobile] of [[1440,900,false],[390,844,true]] as const) {
  test(`exact Workspace route order on ${mobile ? "mobile" : "desktop"}`, async ({page}) => {
    await page.setViewportSize({width,height});
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-large", /^[01]$/);
    if(mobile) await button(page,"Open navigation").click();
    const nav=page.getByRole("navigation",{name:mobile?"Mobile navigation":"Primary navigation"});
    await expect(nav).toBeVisible();
    const workspace=nav.locator(".nav-group:not(.nav-categories)").getByRole("link");
    await expect(workspace).toHaveText(["Home","All tools","Workbench","Recent","Saved tools","Community","Settings"]);
    await expect(nav.locator(".nav-categories").getByRole("link",{name:"Workbench",exact:true})).toHaveCount(0);
  });
}
