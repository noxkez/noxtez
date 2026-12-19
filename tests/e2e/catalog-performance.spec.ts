import { expect, test } from "@playwright/test";

test("directory keeps all cards and syncs favorite changes through one directory subscription", async ({ page, context }) => {
  await page.addInitScript(() => {
    const add = window.addEventListener.bind(window);
    window.addEventListener = (...args: Parameters<typeof window.addEventListener>) => {
      if (args[0] === "noxtez:personal") document.documentElement.dataset.personalSubscriptions =
        String(Number(document.documentElement.dataset.personalSubscriptions ?? 0) + 1);
      add(...args);
    };
  });
  await page.goto("/tools");
  await expect(page.locator("html")).toHaveAttribute("data-personal-subscriptions", /^[1-9]\d*$/);
  const cards = page.locator(".tool-grid .tool-card");
  const total = await cards.count();
  expect(total).toBeGreaterThan(50);
  const title = (await cards.first().locator("strong").innerText()).trim();
  const href = await cards.first().getByRole("link").getAttribute("href");
  expect(href).toBeTruthy();
  await cards.first().getByRole("button", { name: "Save " + title, exact: true }).click();
  await expect(cards.first().getByRole("button", { name: "Unsave " + title, exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(cards).toHaveCount(total);
  expect(await page.locator("html").evaluate(el => Number(el.getAttribute("data-personal-subscriptions")))).toBeLessThan(20);
  const other = await context.newPage();
  await other.goto("/tools");
  await other.locator(".tool-grid .tool-card").first().getByRole("button", { name: "Unsave " + title, exact: true }).click();
  await expect(cards.first().getByRole("button", { name: "Save " + title, exact: true })).toHaveAttribute("aria-pressed", "false");
  await other.close();

  const search = page.getByRole("textbox", { name: "Search the catalog" });
  await search.fill(title);
  await expect(page.locator('.tool-grid .tool-card a[href="' + href + '"]')).toBeVisible();
  const count = await cards.count();
  expect(count).toBeLessThan(total);
  await search.clear();
  await expect(cards).toHaveCount(total);
  await page.getByRole("combobox", { name: "Category" }).selectOption("developer");
  expect(await cards.count()).toBeLessThan(total);
});

test("Home scene retains keyboard navigation to its tool", async ({ page }) => {
  await page.goto("/");
  const shortcut = page.locator(".drop-scene:not(.drop-decoration) a[href='/tools/pdf-merge']");
  await expect(shortcut).toHaveAttribute("aria-label", /Open .*PDF/i);
  await shortcut.focus();
  await shortcut.press("Enter");
  await expect(page).toHaveURL(/\/tools\/pdf-merge$/);
});
