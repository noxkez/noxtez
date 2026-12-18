import {expect,test,type Page} from "@playwright/test";
import {PDFDocument} from "pdf-lib";

const csv = {name:"sales.csv",mimeType:"text/csv",buffer:Buffer.from("Product,Units\nPens,15\n")};

async function pdfFixture(){
  const document=await PDFDocument.create();
  document.addPage().drawText("Local launchpad test");
  return {name:"receipt.pdf",mimeType:"application/pdf",buffer:Buffer.from(await document.save())};
}

async function openTray(page:Page){
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
  return page.getByLabel("Choose files",{exact:true});
}
const group=(page:Page,name:string)=>page.getByRole("group",{name:"Tools for "+name,exact:true});
const details=(page:Page)=>page.getByRole("region",{name:"File details",exact:true});
const tools=(page:Page)=>page.getByRole("region",{name:"Open with",exact:true});
const sponsors=(page:Page)=>page.getByRole("complementary",{name:"Sponsored placements",exact:true});
const noOverflow=(page:Page)=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1);

test("single file metadata and recommendations split on desktop and stack on mobile without changing sponsors",async({page})=>{
  const pdf=await pdfFixture();
  for(const width of [1440,1280,360]){
    await page.setViewportSize({width,height:900});
    const picker=await openTray(page);
    const board=sponsors(page);
    await expect(board).toBeVisible();
    const adLinks=await board.locator(".ad-tile").evaluateAll(links=>links.map(link=>link.getAttribute("href")));
    expect(adLinks).toHaveLength(5);

    await picker.setInputFiles(pdf);
    await expect(details(page).getByText(pdf.name,{exact:true}).first()).toBeVisible();
    await expect(details(page).getByText(/PDF\s+1\.[0-9].*(B|KB|MB)/).first()).toBeVisible();
    await expect(tools(page).getByRole("button",{name:"PDF Editor",exact:true})).toBeVisible();
    const cards=group(page,pdf.name).getByRole("button");
    const background=await cards.nth(1).evaluate(button=>getComputedStyle(button).backgroundColor);
    await expect(cards.nth(2)).toHaveCSS("background-color",background);
    await expect(details(page).locator('[data-testid="tray-file-preview"] img')).toHaveCount(0);
    const left=await details(page).boundingBox(),right=await tools(page).boundingBox(),ads=await board.boundingBox();
    expect(left).not.toBeNull();expect(right).not.toBeNull();expect(ads).not.toBeNull();
    if(width>=1280){
      expect(right!.x).toBeGreaterThanOrEqual(left!.x+left!.width-1);
      expect(Math.abs(right!.y-left!.y)).toBeLessThanOrEqual(2);
      expect(ads!.x).toBeGreaterThanOrEqual(right!.x+right!.width-1);
    }else{
      expect(right!.y).toBeGreaterThanOrEqual(left!.y+left!.height-1);
      expect(Math.abs(right!.x-left!.x)).toBeLessThanOrEqual(2);
      expect(ads!.y).toBeGreaterThanOrEqual(right!.y+right!.height-1);
    }
    expect(await board.locator(".ad-tile").evaluateAll(links=>links.map(link=>link.getAttribute("href")))).toEqual(adLinks);
    expect(await noOverflow(page)).toBe(true);
  }
});

test("mobile mixed tray exposes every single-file recommendation with no More toggle",async({page})=>{
  await page.setViewportSize({width:360,height:900});
  const pdf=await pdfFixture();
  const picker=await openTray(page);
  const actionNames=async(name:string)=>group(page,name).getByRole("button").allTextContents();
  const expectActions=async(name:string)=>{
    const actions=group(page,name).getByRole("button");
    await expect(actions.first()).toBeVisible();
    const names=await actionNames(name);
    expect(names.length).toBeGreaterThan(3);
    for(const action of await actions.all())await expect(action).toBeVisible();
    return names;
  };
  await picker.setInputFiles(csv);
  const csvActions=await expectActions(csv.name);
  await page.getByRole("button",{name:"Clear tray",exact:true}).click();
  await picker.setInputFiles(pdf);
  const pdfActions=await expectActions(pdf.name);
  await page.getByRole("button",{name:"Clear tray",exact:true}).click();
  await picker.setInputFiles([csv,pdf]);
  expect(await expectActions(csv.name)).toEqual(csvActions);
  expect(await expectActions(pdf.name)).toEqual(pdfActions);
  await expect(tools(page).locator("details, summary")).toHaveCount(0);
  await expect(tools(page).getByRole("button",{name:/^more tools|^show all/i})).toHaveCount(0);
  expect(await noOverflow(page)).toBe(true);
});

test("raster thumbnail is local and keyboard removal restores the empty drop",async({page})=>{
  const picker=await openTray(page);
  const bytes=await page.evaluate(()=>{
    const canvas=document.createElement("canvas");
    canvas.width=48;canvas.height=24;
    const ctx=canvas.getContext("2d")!;ctx.fillStyle="#5337ad";ctx.fillRect(0,0,48,24);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await picker.setInputFiles({name:"local-banner.png",mimeType:"image/png",buffer:Buffer.from(bytes,"base64")});
  const thumbnail=details(page).locator('[data-testid="tray-file-preview"] img');
  await expect(thumbnail).toBeVisible();
  await expect(thumbnail).toHaveAttribute("src",/^blob:/);
  await expect.poll(()=>thumbnail.evaluate(node=>{const image=node as HTMLImageElement;return [image.naturalWidth,image.naturalHeight];})).toEqual([48,24]);
  const remove=details(page).getByRole("button",{name:"Remove local-banner.png",exact:true});
  await remove.focus();
  await remove.press("Enter");
  await expect(thumbnail).toHaveCount(0);
  await expect(page.locator(".launchpad").getByRole("button",{name:"Choose files",exact:true})).toBeVisible();
  await expect(sponsors(page).locator(".ad-tile")).toHaveCount(5);
});
