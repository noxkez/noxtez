import { expect, test } from "@playwright/test";

test("catalog shows clear groups and grows the compact list without repeating tools", async ({ page }) => {
  await page.goto("/tools");
  const groups = page.getByRole("region",{name:"Browse by category"});
  await expect(groups.getByRole("link",{name:/PDF & Documents.*tools/})).toHaveAttribute("href","/categories/pdf");
  const rows = page.locator("#directory-tool-list > li");
  await expect(rows).toHaveCount(24);
  await page.getByRole("button",{name:"Show 24 more tools"}).click();
  await expect(rows).toHaveCount(48);
  const hrefs = await rows.locator("a").evaluateAll(links => links.map(link => link.getAttribute("href")));
  expect(new Set(hrefs).size).toBe(48);
  await expect(rows.nth(24).getByRole("link")).toBeFocused();
  await expect(rows.first().getByRole("button",{name:/Save /})).toBeVisible();
});

test("mobile filtering is usable and category links retain their own search scope", async ({ page }) => {
  await page.setViewportSize({ width:375,height:812 });
  await page.goto("/tools");
  const search = page.getByRole("textbox",{name:"Search the catalog"});
  const groups = page.getByRole("region",{name:"Browse by category"});
  const category = page.getByRole("combobox",{name:"Category"});
  await category.selectOption("pdf");
  await search.fill("Merge PDF");
  await expect(page.locator("#directory-tool-list a").first()).toHaveAttribute("href","/tools/pdf-merge");
  await expect(groups).toHaveCount(0);
  await search.fill("zzzznomatchingtool");
  await expect(page.getByText("No tools match your search.")).toBeVisible();
  await page.getByRole("button",{name:"Clear filters"}).click();
  await expect(search).toBeFocused();
  await expect(category).toHaveValue("");
  await expect(groups).toBeVisible();
  const layouts = await page.evaluate(() => ({ width:window.innerWidth,content:document.documentElement.scrollWidth }));
  expect(layouts.content).toBeLessThanOrEqual(layouts.width);
  await groups.getByRole("link",{name:/PDF & Documents.*tools/}).click();
  await expect(page).toHaveURL(/\/categories\/pdf$/);
  await expect(category).toHaveCount(0);
  await search.fill("JSON Formatter");
  await expect(page.locator("#directory-tool-list a[href='/tools/json-format']")).toHaveCount(0);
});
