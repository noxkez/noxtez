import { test,expect,type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import AxeBuilder from "@axe-core/playwright";

async function pngFixture(page:Page) {
  const data = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 30;canvas.height = 20;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#7046e5";context.fillRect(0,0,30,20);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  return { name:"sample.png",mimeType:"image/png",buffer:Buffer.from(data,"base64") };
}
async function join(page:Page,username:string) {
  await page.goto("/community");
  await page.getByRole("button",{name:"Join community"}).click();
  await page.getByRole("textbox",{name:"Username",exact:true}).fill(username);
  await page.getByRole("textbox",{name:"Display name"}).fill(username);
  await page.getByRole("button",{name:"Create identity"}).click();
  await expect(page.getByRole("button",{name:"My profile"})).toBeVisible();
}

test("discover, search, tools, favorites and recent usage",async ({page}) => {
  await page.goto("/");
  await expect(page.getByRole("heading",{name:"Your everyday digital toolkit."})).toBeVisible();
  await page.getByRole("button",{name:/Search \d+ tools by name or task/}).click();
  await page.getByRole("textbox",{name:"Find tools"}).fill("json format");
  await page.getByRole("dialog").getByRole("link",{name:/JSON Formatter/}).click();
  await expect(page).toHaveURL(/\/tools\/json-format$/);
  await page.getByRole("button",{name:"Save tool"}).click();
  await page.getByRole("button",{name:"Use sample"}).click();
  await page.getByRole("button",{name:"Run tool"}).click();
  await expect(page.getByText("Processing complete.")).toBeVisible();
  await expect(page.locator(".tool-output-text")).toContainText('"project": "Noxtez"');
  const first = page.waitForEvent("download");
  await page.getByRole("button",{name:"Download result"}).click();
  const saved = await first;
  assertJson(JSON.parse(await readFile((await saved.path())!,"utf8")));
  await page.getByRole("link",{name:"Saved tools",exact:true}).click();
  await expect(page.getByRole("link",{name:"JSON Formatter",exact:true})).toHaveCount(2);
  await page.goto("/categories/data");
  await expect(page.getByRole("heading",{name:"Data & Spreadsheets"})).toBeVisible();
  await page.getByRole("textbox",{name:"Search the catalog"}).fill("csv summary");
  await expect(page.getByRole("link",{name:/CSV Summary/})).toBeVisible();
  await page.goto("/workflows/csv-cleanup");
  await page.getByRole("textbox",{name:"Source text"}).fill("name,value\na,2\na,2");
  await page.getByRole("button",{name:"Run tool"}).click();
  await expect(page.locator(".tool-output-text")).toContainText('"value": "2"');
});
function assertJson(value:{project:string}) { expect(value.project).toBe("Noxtez"); }

test("universal file staging and real downloadable PDF merge",async ({page}) => {
  const tinyPdf = async (name:string,size:number) => {
    const pdf = await PDFDocument.create();
    pdf.addPage([size,400]);
    return { name,mimeType:"application/pdf",buffer:Buffer.from(await pdf.save()) };
  };
  await page.goto("/");
  await page.locator('input[aria-label="Choose files"]').setInputFiles([await tinyPdf("a.pdf",200),await tinyPdf("b.pdf",210)]);
  await page.getByRole("button",{name:"Merge PDF",exact:true}).click();
  await expect(page.getByRole("button",{name:"Move b.pdf up"})).toBeVisible();
  await page.getByRole("button",{name:"Move b.pdf up"}).click();
  await page.getByRole("button",{name:"Run tool"}).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button",{name:/merged\.pdf/}).click();
  const output = await PDFDocument.load(await readFile((await (await download).path())!));
  expect(output.getPageCount()).toBe(2);
  expect(output.getPage(0).getWidth()).toBe(210);

  await page.reload();
  const picker = page.getByLabel("Open local file");
  await picker.setInputFiles(await tinyPdf("first.pdf",290));
  await expect(page.getByRole("button",{name:"Add more files"})).toBeVisible();
  await picker.setInputFiles({name:"bad.pdf",mimeType:"application/pdf",buffer:Buffer.from("no pdf signature")});
  await expect(page.locator(".processor-input").getByRole("alert")).toContainText("Does not match a valid PDF file");
  await expect(page.getByText("first.pdf",{exact:true})).toBeVisible();
  await picker.setInputFiles(await tinyPdf("second.pdf",320));
  await expect(page.getByText("second.pdf",{exact:true})).toBeVisible();
  await expect(page.locator(".processor-files li")).toHaveCount(2);
  await page.getByRole("button",{name:"Run tool"}).click();
  const secondDownload = page.waitForEvent("download");
  await page.getByRole("button",{name:/merged[.]pdf/}).click();
  const merged = await PDFDocument.load(await readFile((await (await secondDownload).path())!));
  expect(merged.getPages().map(p => p.getWidth())).toEqual([290,320]);
});

test("browser raster engines and QR emit actual images",async ({page}) => {
  await page.goto("/tools/image-info");
  const image = await pngFixture(page);
  for (const id of ["image-info","image-compress","image-convert","image-resize","image-rotate","qr-code"]) {
    await page.goto("/tools/"+id);
    if (id === "qr-code") await page.getByRole("button",{name:"Use sample"}).click();
    else await page.locator('input[aria-label="Open local file"]').setInputFiles(image);
    if (id === "image-resize") await page.getByRole("spinbutton",{name:/Target pixels/}).fill("15");
    if (id === "image-convert") await page.getByRole("combobox",{name:"Output format"}).selectOption("JPEG");
    await page.getByRole("button",{name:"Run tool"}).click();
    await expect(page.getByText("Processing complete.")).toBeVisible();
    if (id === "image-info") {
      await expect(page.locator(".tool-output-text")).toContainText('"width": 30');
    } else {
      const ready = page.waitForEvent("download");
      await page.locator(".output-download").click();
      const bytes = await readFile((await (await ready).path())!);
      if (id === "image-compress") { expect(bytes.toString("ascii",0,4)).toBe("RIFF");expect(bytes.toString("ascii",8,12)).toBe("WEBP"); }
      else if (id === "image-convert") expect([...bytes.subarray(0,3)]).toEqual([255,216,255]);
      else {
        expect(bytes.toString("ascii",1,4)).toBe("PNG");
        if (id === "image-rotate") { expect(bytes.readUInt32BE(16)).toBe(20); expect(bytes.readUInt32BE(20)).toBe(30); }
        if (id === "image-resize") { expect(bytes.readUInt32BE(16)).toBe(15); expect(bytes.readUInt32BE(20)).toBe(10); }
        if (id === "qr-code") expect(bytes.readUInt32BE(16)).toBeGreaterThan(100);
      }
    }
  }
});

test("Tez registry guidance, missing provider and safe rendering",async ({page,request,baseURL}) => {
  await page.goto("/");
  await page.getByRole("button",{name:"Ask Tez"}).click();
  const dialog = page.getByRole("dialog",{name:"Tez assistant"});
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button",{name:"Merge several PDFs"}).click();
  await expect(dialog.getByText("Verified tool catalog")).toBeVisible();
  await expect(dialog.getByRole("link",{name:/Merge PDF/})).toHaveAttribute("href","/tools/pdf-merge");
  await dialog.getByRole("link",{name:/Open full page/}).click();
  await expect(page).toHaveURL(/\/tez$/);
  await page.getByRole("textbox",{name:"Message Tez"}).fill("Compress a video");
  await page.getByRole("button",{name:"Send message"}).click();
  await expect(page.getByText("The catalog has no enabled tool for that request.")).toBeVisible();
  await page.getByRole("button",{name:"Regenerate"}).click();
  await expect(page.getByText("The catalog has no enabled tool for that request.")).toBeVisible();
  const fallback = await request.post("/api/tez",{headers:{Origin:baseURL!},data:{mode:"general",turns:[{role:"user",content:"Explain a lunar eclipse."}]}});
  expect(fallback.status()).toBe(200);
  expect((await fallback.json()).text).toContain("General AI is currently unavailable");
  const rejected = await request.post("/api/tez",{headers:{Origin:"https://invalid.example"},data:{mode:"tool",turns:[{role:"user",content:"Merge PDFs"}]}});
  expect(rejected.status()).toBe(403);
  await page.route("**/api/tez",async route => {
    if (route.request().method() === "POST") await route.fulfill({json:{source:"provider",text:'<img src=x onerror="alert(1)">\n\n[bad](javascript:alert%281%29)\n\n**Visible answer**\n\n'+String.fromCharCode(96).repeat(3)+"javascript\nconst value = 1;\n"+String.fromCharCode(96).repeat(3),recommendations:[]}});
    else await route.continue();
  });
  await page.getByRole("textbox",{name:"Message Tez"}).fill("Safety rendering test");
  await page.getByRole("button",{name:"Send message"}).click();
  await expect(page.getByText("Visible answer",{exact:true})).toBeVisible();
  await expect(page.locator(".tez-markdown img,.tez-markdown a[href^='javascript:']")).toHaveCount(0);
  await expect(page.locator(".tez-markdown .syntax-keyword")).toContainText("const");
});

test("live community identity, message, reply, reaction, edit and deletion",async ({page,browser}) => {
  await join(page,"alpha_tester");
  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  try {
    await join(other,"beta_tester");
    await expect(other.getByText("Live",{exact:true})).toBeVisible();
    await page.getByRole("textbox",{name:"Write a message"}).fill("Hello @beta_tester <script>never execute</script>");
    await page.getByRole("button",{name:"Send",exact:true}).click();
    await expect(other.getByRole("link",{name:"@beta_tester",exact:true})).toBeVisible();
    await expect(other.locator(".chat-message-body")).toContainText("<script>never execute</script>");
    await expect(other.locator(".chat-message-body script")).toHaveCount(0);
    await other.getByRole("button",{name:"React 👍"}).click();
    await expect(other.getByRole("button",{name:"React 👍"})).toHaveAttribute("aria-pressed","true");
    await other.getByRole("button",{name:"Reply to message"}).click();
    await other.getByRole("textbox",{name:"Write a message"}).fill("Thanks for the message!");
    await other.getByRole("button",{name:"Send",exact:true}).click();
    await expect(page.getByText("Thanks for the message!")).toBeVisible();
    await page.getByRole("button",{name:"My profile"}).click();
    await page.getByRole("textbox",{name:"Display name"}).fill("Alpha updated");
    await page.locator('input[aria-label="Choose profile picture"]').setInputFiles(await pngFixture(page));
    await expect(page.locator(".profile-preview img")).toBeVisible();
    await page.getByRole("button",{name:"Remove photo"}).click();
    await expect(page.locator(".profile-preview img")).toHaveCount(0);
    await page.getByRole("textbox",{name:"Bio"}).fill("Testing my public profile.");
    await page.getByRole("button",{name:"Save profile"}).click();
    await expect(page.getByText("Profile saved.")).toBeVisible();
    await page.goto("/community/profile/alpha_tester");
    await expect(page.getByRole("heading",{name:"Alpha updated"})).toBeVisible();
    await page.goto("/community");
    await page.getByRole("button",{name:"My profile"}).click();
    await page.getByRole("button",{name:"Delete identity"}).click();
    await page.getByRole("textbox",{name:"Confirm username"}).fill("alpha_tester");
    await page.getByRole("button",{name:"Permanently delete"}).click();
    await expect(page.getByRole("button",{name:"Join community"})).toBeVisible();
    await expect(other.locator(".chat-message-body").filter({hasText:"never execute"})).toHaveCount(0);
  } finally { await otherContext.close(); }
});

test("owner credential gate, catalog changes, sponsor campaign and aggregates",async ({page,request,baseURL}) => {
  await page.setViewportSize({width:1440,height:900});
  expect((await request.get("/api/owner")).status()).toBe(403);
  const mutation = await request.post("/api/owner",{headers:{Origin:baseURL!},data:{action:"room",slug:"unsafe"}});
  expect(mutation.status()).toBe(403);
  await page.goto("/");
  await expect(page.locator(".ad-tile")).toHaveCount(5);
  await page.getByRole("link",{name:/Sponsor a slot/}).click();
  await expect(page).toHaveURL(/\/contact\?slot=1#sponsorship$/);
  const sponsorship=page.getByRole("region",{name:"Sponsorship · Slot 01"});
  await expect(sponsorship).toBeVisible();
  await expect(sponsorship.getByRole("link",{name:"Community"})).toBeVisible();
  await expect(sponsorship.getByRole("link",{name:"GitHub"})).toHaveCount(0);
  const contactCards=sponsorship.getByRole("list",{name:"Public contact links"}).getByRole("link");
  await expect(contactCards.nth(0)).toHaveAttribute("data-contact-provider","email");
  await expect(contactCards).toHaveCount(1);
  await expect(sponsorship.getByRole("link",{name:"LinkedIn",exact:true})).toHaveCount(0);
  await expect(contactCards.first()).toHaveAttribute("href",/^mailto:vishruthrayal@gmail[.]com[?]subject=.*slot%2001$/);
  await expect(page.getByRole("button",{name:"Send inquiry"})).toHaveCount(0);
  await page.goto("/owner");
  await page.getByLabel("Owner email").fill("owner@example.test");
  await page.getByLabel("Password",{exact:true}).fill("synthetic-password-owner-test");
  await page.getByLabel("Authenticator code").fill("123456");
  await page.getByRole("button",{name:"Sign in",exact:true}).click();
  await page.getByRole("button",{name:"Catalog",exact:true}).click();
  const json = page.locator("details").filter({has:page.getByText("JSON Formatter",{exact:true})});
  await json.locator("summary").click();
  await json.getByLabel("Enabled in public catalog").uncheck();
  await json.getByRole("button",{name:"Save",exact:true}).click();
  await expect(page.getByText("Change saved.")).toBeVisible();
  const disabled = await page.request.get("/tools/json-format");
  expect(disabled.status()).toBe(404);
  await json.getByLabel("Enabled in public catalog").check();
  await json.getByRole("button",{name:"Save",exact:true}).click();
  await expect.poll(async () => (await page.request.get("/tools/json-format")).status()).toBe(200);
  await page.getByRole("button",{name:"Sponsors",exact:true}).click();
  await page.getByLabel("Homepage slots (0–24)").fill("3");
  await page.getByRole("button",{name:"Update slots"}).click();
  await expect.poll(async()=> (await (await page.request.get("/api/owner")).json()).homeSlots).toBe(3);
  await page.getByText("New sponsor campaign",{exact:true}).click();
  await page.getByLabel("Sponsor name").fill("Example sponsor");
  await page.getByLabel("HTTPS destination").fill("https://example.com/verified-test");
  const sponsorDescription="Compare monthly reports, check spreadsheet data, and reconcile file exports in one workspace.";
  await page.getByLabel("Description").fill(sponsorDescription);
  await page.getByLabel("Optional logo").setInputFiles({name:"sample.png",mimeType:"image/png",buffer:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAIAAAD8GO2jAAAAKklEQVR4nGPIMrxHU8QwasGoBaMWjFowasGoBaMWjFowasGoBaMWDBULAJPK5EzEJ+c/AAAAAElFTkSuQmCC","base64")});
  await expect(page.getByAltText("Sponsor logo preview")).toBeVisible();
  await page.getByLabel("Start (UTC)").fill("2020-01-01T00:00");
  await page.getByLabel("End (UTC)").fill("2099-01-01T00:00");
  await page.getByLabel("Active",{exact:true}).check();
  await page.getByRole("button",{name:"Save",exact:true}).click();
  await expect(page.getByText(/Example sponsor · 0 views · 0 clicks/)).toBeVisible();
  await page.goto("/");
  const sponsor = page.getByRole("complementary",{name:"Sponsored placements"});
  await expect(sponsor.locator(".ad-tile")).toHaveCount(3);
  await sponsor.scrollIntoViewIfNeeded();
  await expect(sponsor.getByText("Sponsored",{exact:true})).toBeVisible();
  const bookedCard=sponsor.getByRole("link",{name:/Visit sponsor/});
  await expect(bookedCard.getByText("Example sponsor",{exact:true})).toBeVisible();
  const description=bookedCard.getByText(sponsorDescription,{exact:true});
  await expect(description).toBeVisible();
  await expect.poll(()=>bookedCard.locator("img").evaluate(img=>img instanceof HTMLImageElement&&img.complete&&img.naturalWidth>0)).toBe(true);
  expect(await description.evaluate(el=>el.scrollHeight<=el.clientHeight+1 && parseFloat(getComputedStyle(el).fontSize)>=13)).toBe(true);
  const sponsorLink = await bookedCard.getAttribute("href");
  const click = await request.get(sponsorLink!,{maxRedirects:0});
  expect(click.status()).toBe(302);
  expect(click.headers().location).toBe("https://example.com/verified-test");
  await expect.poll(async () => {
    const state = await (await page.request.get("/api/owner")).json();
    return [state.sponsors[0].impressions,state.sponsors[0].clicks];
  }).toEqual(["1","1"]);
});

test("workspace fits representative mobile, tablet and desktop sizes",async ({page}) => {
  for (const width of [320,375,390,768,1024,1440,1920]) {
    await page.setViewportSize({width,height:900});
    await page.goto("/");
    const quickActions = page.getByRole("heading",{name:"Quick actions"});
    if (width <= 640) await expect(quickActions).toBeHidden();
    else await expect(quickActions).toBeVisible();
    if([390,1440].includes(width))await page.screenshot({path:"test-results/home-"+width+".png"});
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize({width:390,height:844});
  await page.goto("/");
  await page.getByRole("button",{name:"Open navigation"}).click();
  await expect(page.getByRole("navigation",{name:"Mobile navigation"})).toBeVisible();
  await page.getByRole("navigation",{name:"Mobile navigation"}).getByRole("link",{name:"All tools"}).click();
  await expect(page).toHaveURL(/\/tools$/);
  await page.getByRole("button",{name:"Ask Tez"}).click();
  const tez=page.getByRole("dialog",{name:"Tez assistant"});
  await expect(tez).toBeVisible();
  await expect(page).toHaveURL(/\/tools$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await tez.getByRole("button",{name:"Close Tez"}).click();
  await page.getByRole("button",{name:"Toggle dark mode"}).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
});

test("representative pages pass automated WCAG AA checks",async ({page}) => {
  const violations = [];
  for (const path of ["/","/tools/json-format","/community","/tez"]) {
    await page.goto(path);
    await expect(page.locator("main h1")).toBeVisible();
    const result = await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
    violations.push(...result.violations.map(({id,nodes}) => ({path,id,nodes:nodes.map(node => node.target)})));
  }
  expect(violations).toEqual([]);
});

