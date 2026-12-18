import { expect, test } from "@playwright/test";
import { devices } from "@playwright/test";

test.use({ viewport:devices["Pixel 7"].viewport });

test("Data category opens a CSV gateway with canonical, functional tool links", async ({ page }) => {
  await page.goto("/categories/data");
  await page.getByRole("link",{name:"Find CSV tools by task"}).click();
  await expect(page).toHaveURL(/\/workflows\/csv$/);
  await expect(page.getByRole("heading",{name:"CSV tools by task"})).toBeVisible();
  for (const name of ["Edit & clean","Inspect & compare","Convert & share"]) {
    await expect(page.getByRole("region",{name})).toBeVisible();
  }
  const review = page.getByRole("region",{name:"Inspect & compare"});
  await expect(review.getByRole("link",{name:/CSV Reconciliation/})).toHaveAttribute("href","/tools/csv-reconciliation");
  const hrefs = await page.locator("main a[href^='/tools/']").evaluateAll(links => links.map(link => link.getAttribute("href")));
  expect(hrefs.length).toBeGreaterThan(5);
  expect(new Set(hrefs).size).toBe(hrefs.length);
  await expect(page.getByRole("link",{name:"Clean CSV to JSON"})).toHaveAttribute("href","/workflows/csv-cleanup");
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.getByRole("region",{name:"Convert & share"}).getByRole("link",{name:/CSV to JSON/}).click();
  await expect(page).toHaveURL(/\/tools\/csv-to-json$/);
  await expect(page.getByRole("heading",{name:"CSV to JSON",exact:true})).toBeVisible();
});
