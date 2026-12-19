import { expect, test } from "@playwright/test";

const layouts = {compact:{width:320,height:750},mobile:{width:390,height:844},desktop:{width:1440,height:900}};
const providerFixture = `<main><p>Simulated official checkout</p><p id="origin"></p><p id="storage"></p></main>
<script>
  const checks = [];
  for (const access of [() => parent.document.title, () => parent.localStorage, () => parent.indexedDB]) {
    try { access(); checks.push(false); } catch(e) { checks.push(e.name === "SecurityError"); }
  }
  let cookiesReadable = false;
  try { cookiesReadable = typeof document.cookie === "string"; } catch {}
  document.getElementById("origin").textContent = self.origin;
  document.getElementById("storage").textContent = cookiesReadable && checks.every(Boolean) ? "Own cookie readable; parent DOM and storage denied" : "Isolation failed";
</script>`;

for (const [layout, viewport] of Object.entries(layouts)) {
  test(`the ${layout} coffee controls respect responsive checkout boundaries`, async ({page}) => {
    const requests: Array<{url:string;referrer?:string}> = [];
    await page.setViewportSize(viewport);
    await page.route("https://buymeacoffee.com/**", async route => {
      requests.push({url:route.request().url(),referrer:route.request().headers().referer});
      await route.fulfill({contentType:"text/html",body:providerFixture});
    });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-large", /^[01]$/);
    const navName = {name:"Buy me a coffee",exact:true} as const;
    const home = page.getByRole("main").getByRole("button",navName);
    const top = page.getByRole("banner").getByRole("button",navName);
    await expect(home).toBeVisible();
    await expect(top).toBeVisible();
    expect((await home.boundingBox())!.height).toBeGreaterThanOrEqual(48);
    expect((await top.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect(top.locator("img")).toHaveAttribute("src","/buy-me-a-coffee.svg");
    const overflow = await page.getByRole("banner").evaluate(bar => bar.scrollWidth - bar.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await expect(page.locator('iframe[title="Buy Me a Coffee"]')).toHaveCount(0);
    expect(requests).toEqual([]);

    await page.goto("/workbench");
    await expect(page.getByRole("heading",{name:"Private File Workbench"})).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-large", /^[01]$/);
    expect(requests).toEqual([]);
    const mobile = layout !== "desktop";
    const opener = page.getByRole("button",{name:"Open navigation"});
    if (mobile) await opener.click();
    const nav = page.getByRole("navigation",{name:mobile?"Mobile navigation":"Primary navigation"});
    const side = nav.getByRole("button",navName);
    await expect(side).toBeVisible();
    const navGroup = side.locator("..");
    const settingsNext = await nav.getByRole("link",{name:"Settings",exact:true}).evaluate(link => link.nextElementSibling?.getAttribute("aria-label"));
    expect(settingsNext).toBe("Buy me a coffee");
    expect((await side.boundingBox())!.width).toBeGreaterThanOrEqual((await navGroup.boundingBox())!.width-1);
    await side.click();
    if (mobile) await expect(page.locator("dialog.mobile-drawer")).not.toHaveAttribute("open", "");

    const popup = page.getByRole("dialog",{name:"Support Noxtez"});
    const iframe = popup.locator('iframe[title="Buy Me a Coffee"]');
    const close = popup.getByRole("button",{name:"Maybe later",exact:true});
    await expect(popup).toBeVisible();
    await expect(popup.getByText(/Thanks for supporting Noxtez/)).toBeVisible();
    if (mobile) {
      await expect(iframe).toHaveCount(0);
      await expect(popup.getByRole("button",{name:"Open official checkout"})).toHaveCount(0);
      await expect(popup.getByRole("link",{name:"Buy me a coffee",exact:true})).toHaveAttribute("href","https://buymeacoffee.com/noxkez");
      await expect(popup.getByRole("link")).toHaveCount(1);
      await expect(popup.getByRole("button")).toHaveCount(1);
      await expect(popup.getByText(/₹|rupees/i)).toHaveCount(0);
      const box=(await popup.boundingBox())!;
      expect(Math.abs(box.x+box.width/2-viewport.width/2)).toBeLessThan(2);
      expect(Math.abs(box.y+box.height/2-viewport.height/2)).toBeLessThan(2);
      expect(box.height).toBeLessThan(250);
      expect(requests).toEqual([]);
    } else {
      await expect(iframe).toHaveAttribute("referrerpolicy","no-referrer");
      await expect(iframe).toHaveAttribute("sandbox","allow-scripts allow-forms allow-same-origin");
      await expect(iframe.contentFrame().getByText("https://buymeacoffee.com",{exact:true})).toBeVisible();
      await expect(iframe.contentFrame().getByText("Own cookie readable; parent DOM and storage denied")).toBeVisible();
      expect(requests).toHaveLength(1);
      expect(new URL(requests[0].url).pathname).toBe("/widget/page/noxkez");
      expect(requests[0].referrer).toBeUndefined();
      await expect(popup.getByRole("link",{name:"Continue to Buy Me a Coffee"})).toHaveAttribute("href","https://buymeacoffee.com/noxkez");
      await expect(popup.getByText(/Thank you so much for supporting me!/)).not.toBeVisible();
      await popup.getByText("A note from the creator",{exact:true}).click();
      await expect(popup.getByText(/Thank you so much for supporting me!/)).toBeVisible();
    }
    await close.focus();
    await page.keyboard.press("Escape");
    await expect(popup).not.toBeVisible();
    await expect(mobile ? opener : side).toBeFocused();
    await expect(page.locator('iframe[title="Buy Me a Coffee"]')).toHaveCount(0);

    await top.click();
    await expect(popup).toBeVisible();
    if (mobile) {
      await expect(iframe).toHaveCount(0);
      await expect(popup.getByRole("link",{name:"Buy me a coffee",exact:true})).toBeVisible();
      expect(requests).toEqual([]);
    } else {
      await expect(iframe.contentFrame().getByText("Own cookie readable; parent DOM and storage denied")).toBeVisible();
      expect(requests).toHaveLength(2);
    }
    await close.click();
    await expect(popup).not.toBeVisible();
    await expect(top).toBeFocused();
    await expect(page.locator('iframe[title="Buy Me a Coffee"]')).toHaveCount(0);
  });
}
