import {workflowTools} from "../../src/lib/directory/workflows";
import { test, expect } from "@playwright/test";
import { studioTools } from "../../src/lib/directory/studio";
import { totpAt } from "../../src/server/auth";
test.describe.configure({ timeout: 200000 });
test.use({ actionTimeout: 15000 });
test("every personal utility produces a meaningful result on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const { id } of studioTools.filter((t) => t.studio === "life")) {
    await page.goto("/tools/" + id);
    const s = page.locator(".visual-studio");
    const values: Record<string, [string, string, RegExp]> = {
      "bra-size": ["Full bust", "92", /32D/],
      "hat-glove": ["Head circumference", "57", /Hat · M/],
      "gift-finder": ["Budget", "320", /paperback/],
      "greeting-card": ["Recipient", "Jay", /Jay/],
      "wedding-invite": ["Venue", "Garden", /Garden/],
      "emergency-card": ["Full name", "Jo", /Jo/],
      "baby-names": ["Starts with", "Lun", /Luna/],
      numerology: ["Name in Latin", "Alex", /Name number · 6/],
      zodiac: ["Birth date", "2004-07-01", /Cancer · Ruby/],
      vastu: ["Heading", "90", /East/],
      "eye-power": ["CYL", "-1.25", /-1.25 D/],
      "digital-detox": ["Daily minutes", "180", /7.0 hours/],
      panchang: ["Date", "2026-09-24", /Paksha/],
      "rahu-kaal": ["Date", "2026-09-24", /Thursday/],
    };
    if (values[id]) {
      const [field, value, match] = values[id];
      await s.getByLabel(field).fill(value);
      await expect(s.locator("output"), id).toContainText(match);
    } else if (id === "life-weeks") {
      await s.getByLabel("Birthday").fill("2000-01-01");
      await expect(s.locator("output")).toContainText("weeks lived");
      await s.getByLabel("Goal on this device").fill("Learn piano");
      await s.getByText("Add goal").click();
      await page.reload();
      await s.getByRole("checkbox").check();
    } else if (id === "blood-group") {
      await s.getByLabel("Red cell donor").selectOption("AB+");
      await expect(s.locator("output")).toContainText("Outside standard");
      await s.getByLabel("Recipient").selectOption("AB+");
      await expect(s.locator("output")).toContainText("ABO/Rh compatible");
    } else {
      const text = await s.locator("output").innerText();
      await s.getByText("Another idea").click();
      await expect(s.locator("output")).not.toHaveText(text);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth), id).toBeLessThanOrEqual(360);
  }
});
test("playable boards, timers, generators and tournament winners", async ({ page }) => {
  for (const { id } of studioTools.filter((t) => t.studio === "games")) {
    await page.goto("/tools/" + id);
    const s = page.locator(".visual-studio");
    const button = (name: string) => s.getByRole("button", { name, exact: true });
    if (id === "sudoku") {
      await button("Generate puzzle").click();
      await expect(s.locator("input:read-only").first()).toBeVisible();
      await button("Solve").click();
      await expect(s).toContainText("Solved");
      expect(
        await s.locator("input").evaluateAll((xs) => xs.every((x) => !!(x as HTMLInputElement).value)),
      ).toBe(true);
    } else if (id === "tic-tac-toe") {
      for (const i of [1, 4, 2, 5, 3]) await button("Cell " + i).click();
      await expect(s).toContainText("X wins");
    } else if (id === "minesweeper" || id === "bingo") {
      await button("Cell 1").click();
      await expect(button("Cell 1")).toHaveAttribute("aria-pressed", "true");
    } else if (id === "chess-clock") {
      await button("Start").first().click();
      await button("End turn").click();
      await button("Pause").click();
    } else if (id === "cube-timer") {
      await button("Start").click();
      await button("Stop").click();
      await expect(s).toContainText("Best");
    } else if (id === "scoreboard") {
      await button("+3").first().click();
      await expect(s.locator("output").first()).toHaveText("3");
    } else if (["teams", "secret-santa", "bracket"].includes(id)) {
      await s.locator("textarea").fill("Anne\nJo\nLou\nPat");
      if (id === "teams") {
        await button("Create groups").click();
        await expect(s).toContainText("Group 2");
      }
      if (id === "secret-santa") {
        await button("Draw").click();
        await s.getByText(/Anne · Reveal/).click();
        await expect(s).toContainText(/Anne · Give to (Jo|Lou|Pat)/);
      }
      if (id === "bracket") {
        await button("Create bracket").click();
        const matches = s
          .locator(".visual-row")
          .filter({ has: page.getByRole("button", { name: /^(Anne|Jo|Lou|Pat)$/ }) });
        await matches.nth(0).getByRole("button").first().click();
        await matches.nth(1).getByRole("button").first().click();
        await button("Next round").click();
        await matches.nth(0).getByRole("button").first().click();
        await button("Next round").click();
        await expect(s).toContainText("Winner");
      }
    } else {
      if (id === "dice") await button("D20").click();
      await button("Draw").click();
      await expect(s.locator("output")).not.toBeEmpty();
    }
  }
});
test("owner signs in from localhost with same-port origin and a spaced code", async ({ page, baseURL }) => {
  const host = baseURL!.replace("127.0.0.1", "localhost");
  await page.goto(host + "/owner");
  const code = totpAt("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", Math.floor(Date.now() / 30000));
  await page.getByLabel("Owner access key").fill("  noxtez-test-only-owner-access-key-example-123! ");
  await page.getByLabel("Authenticator code").fill(code.slice(0, 3) + " " + code.slice(3));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sponsors", exact: true })).toBeVisible();
  await page.getByText("Sign out", { exact: true }).click();
  await expect(page.getByLabel("Owner access key")).toBeVisible();
});
test("white, one-click black, all tools and local preferences", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await page.getByRole("button", { name: "Toggle dark mode" }).click();
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await page.goto("/settings");
  await expect(page.getByText("Compact sidebar")).toHaveCount(0);
  await page.getByRole("switch", { name: "Reduce motion" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-motion", "1");
  await page.getByLabel("First quick actions").selectOption("Play");
  await page.getByRole("switch", { name: "Private tool use" }).click();
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Play", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.goto("/tools");
  await expect(page.locator(".tool-grid .tool-card")).toHaveCount(1008+workflowTools.length);
  await expect(page.getByText(/Show more tools/)).toHaveCount(0);
});
