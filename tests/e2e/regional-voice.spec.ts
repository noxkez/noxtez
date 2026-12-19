import {expect,test} from "@playwright/test";

test("removed regional voice is unavailable while the media category remains usable",async({page,request})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/tools/regional-voice");
  await expect(page.getByRole("heading",{name:"Page unavailable"})).toBeVisible();

  await page.goto("/categories/media");
  await expect(page.getByRole("link",{name:/Video Compressor/})).toBeVisible();
  await expect(page.getByRole("link",{name:/Regional Voice Preview/})).toHaveCount(0);

  const sitemap=await request.get("/sitemap.xml");
  expect(sitemap.ok()).toBe(true);
  const xml=await sitemap.text();
  expect(xml).not.toContain("/tools/regional-voice");
  expect(xml).toContain("/tools/video-compress");
});
