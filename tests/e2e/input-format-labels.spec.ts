import {expect,test} from "@playwright/test";

test("phone-sized image tool lists JPEG and processes a JPG without enabling unrelated media", async ({page}) => {
  await page.setViewportSize({width:390,height:850});
  await page.goto("/tools/image-convert");
  const open = page.getByLabel("Open local file", {exact:true});
  await expect(open).toHaveAttribute("accept", ".png,.jpg,.jpeg,.webp");
  await expect(page.locator(".tool-drop")).toContainText("JPEG (JPG)");
  const jpg = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 8;
    canvas.height = 8;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#6545de";
    ctx.fillRect(0, 0, 8, 8);
    return canvas.toDataURL("image/jpeg").split(",")[1];
  });
  await open.setInputFiles({name:"sample.jpg", mimeType:"image/jpeg", buffer:Buffer.from(jpg,"base64")});
  await expect(page.locator(".processor-files")).toContainText("sample.jpg");
  await page.getByRole("button", {name:"Run tool", exact:true}).click();
  await expect(page.getByRole("button", {name:/sample-noxtez\.png/})).toBeVisible({timeout:45_000});
});

test("Studio controls distinguish video and audio inputs and disclose codec variation", async ({page}) => {
  for (const [slug,label,ext,excluded] of [
    ["video-compress", /MP4, WebM/, ".mp4", ".mp3"],
    ["audio-trim", /MP3, WAV, M4A/, ".mp3", ".mp4"],
  ] as const) {
    await page.goto("/tools/"+slug);
    const studio = page.locator(".visual-studio");
    const open = studio.getByLabel("Open local file", {exact:true});
    await expect(studio.getByText(/^File formats:/)).toContainText(label);
    await expect(studio.getByText(/^File formats:/)).toContainText("Browser codec support varies");
    const accept = (await open.getAttribute("accept"))?.split(",");
    expect(accept).toContain(ext);
    expect(accept).not.toContain(excluded);
  }
});
