import {expect,test} from "@playwright/test";

test.use({serviceWorkers:"block"});

test("owner publishes homepage sponsor without dates, visitor sees it, then owner pauses it",async({page,browser})=>{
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
  }finally{await visitor.close();}
});
