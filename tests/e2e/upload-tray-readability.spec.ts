import { expect,test } from "@playwright/test";

test("file tray wraps long names and has a touch-sized, labelled remove button", async ({page}) => {
  const fileName = "QuarterlyReportWithAVeryLongUnbrokenFilenameInternationalTeam2026.json";
  for(const width of [320, 1440]){
    await page.setViewportSize({width,height:850});
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
    await page.getByLabel("Choose files",{exact:true}).setInputFiles([
      {name:fileName,mimeType:"application/json",buffer:Buffer.from('{"sample":true}')},
      {name:"notes.txt",mimeType:"text/plain",buffer:Buffer.from("Keep these notes") },
    ]);
    const tray = page.getByRole("list",{name:"Files in the tray"});
    const title=tray.getByText(fileName,{exact:true});
    const metadata=tray.getByText(/^JSON · /);
    const remove=tray.getByRole("button",{name:"Remove "+fileName,exact:true});
    await expect(title).toBeVisible();
    await expect(metadata).toBeVisible();
    await expect(remove.locator("svg")).toHaveAttribute("aria-hidden","true");
    expect(await title.evaluate(node=>parseFloat(getComputedStyle(node).fontSize))).toBeGreaterThanOrEqual(16);
    expect(await metadata.evaluate(node=>parseFloat(getComputedStyle(node).fontSize))).toBeGreaterThanOrEqual(14);
    expect(await remove.evaluate(node=>{const r=node.getBoundingClientRect();return Math.min(r.width,r.height);})).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await remove.focus();
    await remove.press("Enter");
    await expect(title).toHaveCount(0);
    await expect(tray.getByText("notes.txt",{exact:true})).toBeVisible();
    await tray.getByRole("button",{name:"Remove notes.txt",exact:true}).click();
    await expect(tray).toHaveCount(0);
    await expect(page.getByRole("button",{name:"Choose files",exact:true})).toBeVisible();
  }
});
