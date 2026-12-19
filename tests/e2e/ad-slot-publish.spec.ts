import {expect,test} from "@playwright/test";

test.use({serviceWorkers:"block"});

test("owner publishes homepage sponsor without dates, visitor sees it, then owner pauses and removes it without deleting its slot",async({page,browser})=>{
  const name="Test Publish Now Sponsor";
  await page.goto("/owner");
  await page.getByLabel("Owner email").fill("owner@example.test");
  await page.getByLabel("Password",{exact:true}).fill("synthetic-password-owner-test");
  await page.getByLabel("Authenticator code").fill("123456");
  await page.getByRole("button",{name:"Sign in",exact:true}).click();
  await page.getByRole("button",{name:"Sponsors",exact:true}).click();
  const editor=page.locator("details").filter({has:page.locator("summary",{hasText:"New sponsor campaign"})});
  await editor.locator("summary").click();
  await editor.getByLabel("Sponsor name").fill(name);
  await editor.getByLabel("HTTPS destination").fill("https://example.test/");
  await editor.getByLabel("Homepage slot").selectOption("3");
  await expect(editor.getByLabel("Publishing")).toHaveValue("now");
  await expect(editor.getByLabel("Show for")).toHaveValue("7");
  await expect(editor.getByLabel("Start (your local time)")).toHaveCount(0);
  await editor.getByRole("button",{name:"Publish now",exact:true}).click();
  await expect(page.getByText("Change saved.",{exact:true})).toBeVisible();
  const visitor=await browser.newPage({baseURL:new URL(page.url()).origin,serviceWorkers:"block"});
  try{
    await visitor.goto("/");
    await expect(visitor.getByRole("complementary",{name:"Sponsored placements"}).getByRole("link",{name})).toBeVisible();
    await page.bringToFront();
    await expect(page.getByRole("button",{name:"Sponsors",exact:true})).toHaveAttribute("aria-pressed","true");
    const summary=page.locator("summary").filter({hasText:name});
    await expect(summary).toBeVisible();
    await summary.click();
    const existing=summary.locator("..");
    await expect(existing.getByLabel("Publishing")).toHaveValue("keep");
    await expect(existing.getByText("Live",{exact:true})).toBeVisible();
    await existing.getByLabel("Publishing").selectOption("paused");
    await existing.getByRole("button",{name:"Save paused",exact:true}).click();
    await expect(existing.getByText("Paused",{exact:true})).toBeVisible();
    await expect(existing.getByLabel("Publishing")).toHaveValue("keep");
    await visitor.reload();
    await expect(visitor.getByRole("complementary",{name:"Sponsored placements"}).getByRole("link",{name})).toHaveCount(0);
    await page.bringToFront();
    await existing.getByLabel("Publishing").selectOption("now");
    await existing.getByRole("button",{name:"Publish now",exact:true}).click();
    await expect(existing.getByText("Live",{exact:true})).toBeVisible();
    const capacity=await page.getByRole("form",{name:"Homepage ad slots"}).locator('input[name="count"]').inputValue();
    let specified="";
    page.on("request",req=>{
      if(req.method()!=="POST"||!req.url().endsWith("/api/owner"))return;
      const body=req.postDataJSON();
      if(body?.action==="unpublish-sponsor") specified=Object.keys(body).sort().join(",");
    });
    page.once("dialog",async dialog=>{expect(dialog.message()).toContain(name);await dialog.dismiss();});
    await existing.getByRole("button",{name:"Remove sponsor",exact:true}).click();
    await expect(existing.getByText("Live",{exact:true})).toBeVisible();
    expect(specified).toBe("");
    await visitor.reload();
    await expect(visitor.getByRole("complementary",{name:"Sponsored placements"}).getByRole("link",{name})).toBeVisible();
    await page.bringToFront();
    page.once("dialog",async dialog=>{expect(dialog.message()).toContain("slot and campaign history");await dialog.accept();});
    await existing.getByRole("button",{name:"Remove sponsor",exact:true}).click();
    await expect(existing.getByText("Paused",{exact:true})).toBeVisible();
    await expect(existing.getByRole("button",{name:"Remove sponsor",exact:true})).toHaveCount(0);
    expect(specified).toBe("action,id");
    await expect(page.getByRole("form",{name:"Homepage ad slots"}).locator('input[name="count"]')).toHaveValue(capacity);
    await expect(existing.getByLabel("Homepage slot")).toHaveValue("3");
    await visitor.reload();
    await expect(visitor.getByRole("complementary",{name:"Sponsored placements"}).getByRole("link",{name})).toHaveCount(0);
  }finally{await visitor.close();}
});
