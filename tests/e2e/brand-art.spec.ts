import { expect, test } from "@playwright/test";

test("Noxtez artwork follows light, dark, and system themes",async({page,request})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.emulateMedia({colorScheme:"light"});
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
  const brand=page.getByRole("complementary",{name:"Sidebar"}).getByRole("link",{name:"Noxtez home"});
  const mark=brand.locator(".noxtez-brand-mark"), word=brand.locator(".noxtez-brand-wordmark");
  await expect(mark).toHaveCSS("background-image",/\/noxtez-mark-light\.svg/);
  await expect(word).toHaveCSS("background-image",/\/noxtez-wordmark-light\.svg/);
  await page.emulateMedia({colorScheme:"dark"});
  await expect(mark).toHaveCSS("background-image",/\/noxtez-mark\.svg/);
  await expect(word).toHaveCSS("background-image",/\/noxtez-wordmark\.svg/);
  await expect(page.getByRole("contentinfo").getByRole("link",{name:"Noxtez home"}).locator(".noxtez-brand-wordmark")).toBeVisible();
  await page.getByRole("button",{name:"Collapse sidebar"}).click();
  await expect(mark).toBeVisible();
  await expect(word).not.toBeVisible();
  const headerWord=page.getByRole("banner").getByRole("link",{name:"Noxtez home"}).locator(".noxtez-brand-wordmark");
  await expect(headerWord).toBeVisible();
  await expect(headerWord).toHaveCSS("background-image",/\/noxtez-wordmark\.svg/);
  await page.emulateMedia({colorScheme:"light"});
  await expect(headerWord).toHaveCSS("background-image",/\/noxtez-wordmark-light\.svg/);
  const collapsedCoffee=page.getByRole("navigation",{name:"Primary navigation"}).getByRole("button",{name:"Buy me a coffee",exact:true});
  await expect(collapsedCoffee.getByText("Buy me a coffee",{exact:true})).toBeVisible();
  await expect(collapsedCoffee.locator("img")).toBeVisible();
  for(const path of ["/noxtez-mark.svg","/noxtez-wordmark.svg","/noxtez-mark-light.svg","/noxtez-wordmark-light.svg","/icon.svg","/app-icon-192.png","/app-icon-512.png","/app-icon-maskable.png"]){
    const res=await request.get(path);
    expect(res.ok(),path).toBeTruthy();
    expect(res.headers()["content-type"],path).toMatch(/image\/(svg\+xml|png)/);
  }
});

for(const width of [320,390]){
  test(`Noxtez brand remains visible in the ${width}px header and drawer`,async({page})=>{
    await page.setViewportSize({width,height:820});
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
    const header=page.getByRole("banner");
    await expect(header.getByRole("link",{name:"Noxtez home"}).locator(".noxtez-brand-mark")).toBeVisible();
    expect(await header.evaluate(bar=>bar.scrollWidth-bar.clientWidth)).toBeLessThanOrEqual(1);
    await page.getByRole("button",{name:"Open navigation"}).click();
    const drawer=page.getByRole("dialog",{name:"Noxtez navigation"});
    await expect(drawer.locator(".noxtez-brand-mark")).toBeVisible();
    await expect(drawer.locator(".noxtez-brand-wordmark")).toBeVisible();
  });
}

test("a narrow desktop keeps one reachable full wordmark without clipping its header controls",async({page})=>{
  await page.setViewportSize({width:701,height:840});
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
  const header=page.getByRole("banner");
  const side=page.getByRole("complementary",{name:"Sidebar"});
  const headerWord=header.locator(".noxtez-brand-wordmark");
  const sideWord=side.locator(".noxtez-brand-wordmark");
  await expect(sideWord).toBeVisible();
  await expect(headerWord).not.toBeVisible();
  await page.getByRole("button",{name:"Collapse sidebar"}).click();
  await expect(sideWord).not.toBeVisible();
  await expect(headerWord).toBeVisible();
  expect(await header.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
  await expect(header.getByRole("button",{name:/search .* tools/i})).toBeInViewport();
  await expect(header.getByRole("button",{name:"Toggle dark mode"})).toBeInViewport();
  await expect(header.getByRole("button",{name:"Buy me a coffee"})).toBeInViewport();
  await page.getByRole("button",{name:"Expand sidebar"}).click();
  await expect(sideWord).toBeVisible();
  await expect(headerWord).not.toBeVisible();
});
