import { expect, test, type Locator } from "@playwright/test";

async function immediatelyAbove(workbench: Locator, business: Locator) {
  await expect(workbench).toBeVisible();
  await expect(business).toBeVisible();
  expect(await workbench.evaluate(link => link.nextElementSibling?.getAttribute("href"))).toMatch(/^\/categories\//);
  const expected = await business.getAttribute("href");
  await expect.poll(() => workbench.evaluate(link => link.nextElementSibling?.getAttribute("href"))).toBe(expected);
  const first = await workbench.boundingBox();
  const next = await business.boundingBox();
  expect(first!.y + first!.height).toBeLessThanOrEqual(next!.y);
}

for (const layout of ["desktop", "mobile"] as const) {
  test(`Workbench comes right above Business & Finance in ${layout} Home and navigation`, async ({page}) => {
    const mobile = layout === "mobile";
    await page.setViewportSize(mobile ? {width:390,height:844} : {width:1440,height:900});
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-large", /^[01]$/);
    const browse = page.getByRole("region", {name:"Browse by category"});
    await immediatelyAbove(browse.getByRole("link", {name:/^Workbench/}),browse.getByRole("link", {name:/^Business & Finance/}));
    if (mobile) await page.getByRole("button", {name:"Open navigation"}).click();
    const nav = page.getByRole("navigation", {name:mobile?"Mobile navigation":"Primary navigation"});
    const link = nav.getByRole("link", {name:"Workbench",exact:true});
    await immediatelyAbove(link,nav.getByRole("link", {name:/^Business & Finance/}));
    await link.click();
    await expect(page).toHaveURL(/\/workbench$/);
    await expect(page.getByRole("heading", {name:"Private File Workbench"})).toBeVisible();
  });
}
