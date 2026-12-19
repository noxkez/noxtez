import { expect, test, type Locator } from "@playwright/test";

async function immediatelyAbove(firstLink: Locator, nextLink: Locator) {
  await expect(firstLink).toBeVisible();
  await expect(nextLink).toBeVisible();
  const expected = await nextLink.getAttribute("href");
  await expect.poll(() => firstLink.evaluate(link => link.nextElementSibling?.getAttribute("href"))).toBe(expected);
  const first = await firstLink.boundingBox();
  const next = await nextLink.boundingBox();
  expect(first!.y + first!.height).toBeLessThanOrEqual(next!.y);
}

for (const layout of ["desktop", "mobile"] as const) {
  test(`Workbench follows All tools in ${layout} Workspace while its Home entry stays in place`, async ({page}) => {
    const mobile = layout === "mobile";
    await page.setViewportSize(mobile ? {width:390,height:844} : {width:1440,height:900});
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-large", /^[01]$/);
    const browse = page.getByRole("region", {name:"Browse by category"});
    await immediatelyAbove(browse.getByRole("link", {name:/^Workbench/}),browse.getByRole("link", {name:/^Business & Finance/}));
    if (mobile) await page.getByRole("button", {name:"Open navigation"}).click();
    const nav = page.getByRole("navigation", {name:mobile?"Mobile navigation":"Primary navigation"});
    const link = nav.getByRole("link", {name:"Workbench",exact:true});
    const workspace = nav.locator(".nav-group:not(.nav-categories)");
    await immediatelyAbove(workspace.getByRole("link", {name:"All tools",exact:true}),workspace.getByRole("link", {name:"Workbench",exact:true}));
    await expect(nav.locator(".nav-categories").getByRole("link", {name:"Workbench",exact:true})).toHaveCount(0);
    await link.click();
    await expect(page).toHaveURL(/\/workbench$/);
    await expect(page.getByRole("heading", {name:"Private File Workbench"})).toBeVisible();
  });
}
