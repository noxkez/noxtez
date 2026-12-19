import { expect, test, type Locator } from "@playwright/test";

const layouts = {compact:{width:320,height:750},mobile:{width:390,height:844},desktop:{width:1440,height:900}};
const coffee={name:"Buy me a coffee",exact:true} as const;

async function expectCoffeeArtwork(control:Locator){
  await expect(control.locator("img")).toBeVisible();
  await expect(control.locator("img")).toHaveAttribute("src","/buy-me-a-coffee.svg");
  await expect(control.getByText(coffee.name,{exact:true})).toBeVisible();
}

async function compactPanel(popup:Locator,viewport:{width:number;height:number}){
  await expect(popup).toBeVisible();
  await expect(popup.getByRole("heading",{name:"A note from the creator"})).toBeVisible();
  await expect(popup.getByText("I love building whatever comes to my mind - from useful tools and websites to apps and experiments. Some ideas succeed, some don't, but I enjoy creating and sharing them with everyone.",{exact:true})).toBeVisible();
  await expect(popup.getByText("If something I've built has helped you, made your day easier, or saved you some time, consider buying me a coffee. Your support helps me keep building more free projects and bringing new ideas to life",{exact:true})).toBeVisible();
  await expectCoffeeArtwork(popup.getByRole("link",coffee));
  await expect(popup.getByRole("link",coffee)).toHaveAttribute("href","https://buymeacoffee.com/noxkez");
  await expect(popup.getByRole("link")).toHaveCount(1);
  await expect(popup.getByRole("button",{name:"Maybe later"})).toBeVisible();
  await expect(popup.getByRole("button")).toHaveCount(1);
  await expect(popup.locator("iframe")).toHaveCount(0);
  await expect(popup.getByText(/₹|rupees|official checkout/i)).toHaveCount(0);
  const box=(await popup.boundingBox())!;
  expect(Math.abs(box.x+box.width/2-viewport.width/2)).toBeLessThan(2);
  expect(Math.abs(box.y+box.height/2-viewport.height/2)).toBeLessThan(2);
  expect(box.width).toBeLessThanOrEqual(Math.min(390,viewport.width-28)+1);
  expect(box.height).toBeLessThanOrEqual(Math.min(430,viewport.height-28)+1);
}

for(const [layout, viewport] of Object.entries(layouts)){
  test(`the ${layout} support controls open the same centered, link-only note`,async({page})=>{
    const providerRequests:string[]=[];
    await page.setViewportSize(viewport);
    await page.route("https://buymeacoffee.com/**",route=>{providerRequests.push(route.request().url());return route.abort();});
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
    const home=page.getByRole("main").getByRole("button",coffee);
    const top=page.getByRole("banner").getByRole("button",coffee);
    await expectCoffeeArtwork(top);
    await expectCoffeeArtwork(home);
    expect(await page.getByRole("banner").evaluate(bar=>bar.scrollWidth-bar.clientWidth)).toBeLessThanOrEqual(1);
    const popup=page.getByRole("dialog",{name:"A note from the creator"});
    await home.click();
    await compactPanel(popup,viewport);
    await popup.getByRole("button",{name:"Maybe later"}).click();
    await expect(popup).not.toBeVisible();
    await expect(home).toBeFocused();

    await page.goto("/workbench");
    await expect(page.getByRole("heading",{name:"Private File Workbench"})).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
    const mobile=layout!=="desktop";
    const opener=page.getByRole("button",{name:"Open navigation"});
    if(mobile)await opener.click();
    const nav=page.getByRole("navigation",{name:mobile?"Mobile navigation":"Primary navigation"});
    const side=nav.getByRole("button",coffee);
    await expectCoffeeArtwork(side);
    expect(await nav.getByRole("link",{name:"Settings",exact:true}).evaluate(link=>link.nextElementSibling?.getAttribute("aria-label"))).toBe(coffee.name);
    await side.click();
    await compactPanel(popup,viewport);
    if(mobile)await expect(page.locator("dialog.mobile-drawer")).not.toHaveAttribute("open","");
    await page.keyboard.press("Escape");
    await expect(popup).not.toBeVisible();
    await expect(mobile?opener:side).toBeFocused();

    await top.click();
    await compactPanel(popup,viewport);
    await popup.getByRole("button",{name:"Maybe later"}).click();
    await expect(popup).not.toBeVisible();
    await expect(top).toBeFocused();

    const footer=page.getByRole("contentinfo").getByRole("button",coffee);
    await expectCoffeeArtwork(footer);
    await footer.click();
    await compactPanel(popup,viewport);
    expect(providerRequests).toEqual([]);
  });
}
