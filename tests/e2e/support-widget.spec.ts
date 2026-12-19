import { expect, test } from "@playwright/test";

for (const [layout, viewport] of Object.entries({mobile:{width:390,height:844},desktop:{width:1440,height:900}})) {
  test(`the ${layout} home opens an isolated provider frame only when asked`, async ({page}) => {
    const requests: string[] = [];
    await page.setViewportSize(viewport);
    await page.route("https://buymeacoffee.com/**", async route => {
      requests.push(route.request().url());
      await route.fulfill({contentType:"text/html",body:`<main><p>Simulated official checkout.</p><p id="isolation">pending</p></main>
        <script>let isolated=false;try{parent.document.title;}catch{isolated=self.origin==="null";} document.getElementById("isolation").textContent=isolated?"Checkout frame isolated":"Parent unexpectedly accessible";</script>`});
    });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-large", /^[01]$/);
    const trigger=page.getByRole("button",{name:"Buy me a coffee",exact:true});
    await expect(trigger).toBeVisible();
    expect((await trigger.boundingBox())!.height).toBeGreaterThanOrEqual(48);
    await expect(page.locator('iframe[title="Buy Me a Coffee"]')).toHaveCount(0);
    expect(requests).toEqual([]);
    await trigger.click();
    const popup=page.getByRole("dialog",{name:"Support Noxtez"});
    await expect(popup).toBeVisible();
    const iframe=popup.locator('iframe[title="Buy Me a Coffee"]');
    await expect(iframe).toHaveAttribute("referrerpolicy","no-referrer");
    await expect(iframe).toHaveAttribute("sandbox","allow-scripts allow-forms");
    await expect(iframe.contentFrame().getByText("Checkout frame isolated")).toBeVisible();
    expect(requests).toHaveLength(1);
    expect(new URL(requests[0]).pathname).toBe("/widget/page/noxkez");
    await expect(popup.getByRole("link",{name:"Continue to Buy Me a Coffee"})).toHaveAttribute("href","https://buymeacoffee.com/noxkez");
    await popup.getByText("A note from the creator").click();
    await expect(popup.getByText(/Thank you so much for supporting me!/)).toBeVisible();
    const close=popup.getByRole("button",{name:"Close",exact:true});
    await close.focus();
    await page.keyboard.press("Escape");
    await expect(popup).not.toBeVisible();
    await expect(trigger).toBeFocused();
    await expect(page.locator('iframe[title="Buy Me a Coffee"]')).toHaveCount(0);
    await page.goto("/workbench");
    await expect(page.getByRole("heading",{name:"Private File Workbench"})).toBeVisible();
    await expect(page.locator('iframe[title="Buy Me a Coffee"]')).toHaveCount(0);
    const footer=page.getByRole("contentinfo");
    await footer.getByRole("button",{name:"Support Noxtez",exact:true}).click();
    await expect(popup.getByRole("link",{name:"Continue to Buy Me a Coffee"})).toHaveAttribute("href","https://buymeacoffee.com/noxkez");
    await expect(page.locator('iframe[title="Buy Me a Coffee"]')).toHaveCount(0);
    expect(requests).toHaveLength(1);
  });
}
