import {expect,test} from "@playwright/test";

const first=["business","developer","pdf"];
const prefix=["image","design","media","data","text","security","general","calendar","units","validation","math","statistics","maps","barcodes"];
const order=[...first,...prefix];

test("category navigation shares the order across desktop, mobile, Home and All tools",async({page})=>{
  for(const width of [390,1440]){
    await page.setViewportSize({width,height:900});
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
    const browse=page.getByRole("region",{name:"Browse by category",exact:true});
    await expect(browse).toBeVisible();
    const browseOrder=await browse.locator(".category-grid a").evaluateAll(links=>links.map(link=>link.getAttribute("href")));
    expect(browseOrder).toEqual(order.map(id=>"/categories/"+id));
    if(width===390)await page.getByRole("button",{name:"Open navigation"}).click();
    const nav=page.getByRole("navigation",{name:width===390?"Mobile navigation":"Primary navigation"});
    const sidebarOrder=await nav.locator(".nav-categories a").evaluateAll(links=>links.map(link=>link.getAttribute("href")));
    expect(sidebarOrder).toEqual(browseOrder);
  }
  await page.goto("/tools");
  await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
  const category=page.getByRole("combobox",{name:"Category"});
  const options=await category.locator("option").evaluateAll(items=>items.map(option=>(option as HTMLOptionElement).value));
  expect(options).toEqual(["",...order]);
  const cards=()=>page.locator(".tool-grid .tool-card a").evaluateAll(links=>links.map(link=>link.getAttribute("href")));
  const listing=await cards();
  const leading:Array<string|null>=[];
  let priorLength=listing.length;
  for(const id of first){
    await category.selectOption(id);
    await expect(page.locator(".tool-grid .tool-card a")).not.toHaveCount(priorLength);
    const selected=await cards();
    priorLength=selected.length;
    expect(selected.length).toBeGreaterThan(0);
    leading.push(...selected);
  }
  expect(listing.slice(0,leading.length)).toEqual(leading);
  await category.selectOption("");
  await page.getByRole("textbox",{name:"Search the catalog"}).fill("JSON Formatter");
  await expect(page.locator(".tool-grid .tool-card a").first()).toHaveAttribute("href","/tools/json-format");
});
