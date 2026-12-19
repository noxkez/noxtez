import {expect,test} from "@playwright/test";

test("compact Tez opens in place from every trigger and tool answers stay in the browser",async({page})=>{
  const queries:string[]=[];
  await page.route("**/api/tez", route=>{
    queries.push(route.request().method());
    return route.abort();
  });
  const chat=page.getByRole("dialog",{name:"Tez assistant",exact:true});
  const launcher=page.getByRole("button",{name:"Open Tez chat",exact:true});
  const top=page.getByRole("button",{name:"Ask Tez",exact:true});
  const close=chat.getByRole("button",{name:"Close Tez",exact:true});
  await page.setViewportSize({width:1440,height:900});
  await page.goto("/tools");
  const sidebar=page.getByRole("button",{name:"Meet Tez",exact:true});
  await sidebar.click();
  await expect(chat).toBeVisible();
  await expect(close).toBeFocused();
  await expect(page).toHaveURL(/\/tools$/);
  await expect(chat.getByRole("textbox",{name:"Message Tez",exact:true})).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(chat).toBeHidden();
  await expect(sidebar).toBeFocused();
  await top.click();
  await expect(chat).toBeVisible();
  await chat.getByRole("textbox",{name:"Message Tez",exact:true}).fill("Merge several PDFs");
  await chat.getByRole("textbox",{name:"Message Tez",exact:true}).press("Enter");
  await expect(chat.getByText("Verified tool catalog",{exact:true})).toBeVisible();
  await expect(chat.getByRole("link",{name:/Merge PDF/})).toHaveAttribute("href","/tools/pdf-merge");
  expect(queries).toEqual([]);
  await close.click();
  await expect(top).toBeFocused();
  await launcher.click();
  await expect(chat.getByText("Verified tool catalog",{exact:true})).toBeVisible();
  await close.click();

  for(const width of [320,390]){
    await page.setViewportSize({width,height:720});
    await expect(launcher).toHaveCount(1);
    await top.click();
    await expect(chat).toBeVisible();
    await expect(page).toHaveURL(/\/tools$/);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const box=await chat.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x+box!.width).toBeLessThanOrEqual(width);
    expect(box!.y+box!.height).toBeLessThanOrEqual(720);
    expect(box!.height).toBeLessThan(720);
    await close.click();
  }
  const menu=page.getByRole("button",{name:"Open navigation",exact:true});
  await menu.click();
  await page.getByRole("navigation",{name:"Mobile navigation"}).getByRole("button",{name:"Meet Tez",exact:true}).click();
  await expect(chat).toBeVisible();
  await close.click();
  await expect(menu).toBeFocused();
  await launcher.click();
  await chat.getByRole("link",{name:"Open full page",exact:true}).click();
  await expect(page).toHaveURL(/\/tez$/);
  await expect(page.locator("main").getByRole("heading",{name:"Tez",exact:true})).toBeVisible();
  await expect(chat).toHaveCount(0);
  expect(queries).toEqual([]);
});
