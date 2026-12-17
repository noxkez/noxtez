import {expect,test} from "@playwright/test";
import {PDFDocument} from "pdf-lib";

test.use({viewport:{width:390,height:844},hasTouch:true});
test("mobile selects a CSV and hands it to the locally running CSV Studio",async({page})=>{
  await page.goto("/");
  await expect(page.getByRole("heading",{name:"Find the right tool for your file"})).toBeVisible();
  await expect(page.getByText("Your files stay on this device")).toBeVisible();
  await page.getByLabel("Choose files",{exact:true}).setInputFiles({name:"sales.csv",mimeType:"text/csv",buffer:Buffer.from("Order,Amount\n001,25\n")});
  await expect(page.getByText("sales.csv",{exact:true})).toBeVisible();
  await expect(page.locator(".drop-matches button").first()).toHaveText("CSV Studio");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button",{name:"CSV Studio",exact:true}).click();
  await expect(page).toHaveURL(/\/tools\/csv-studio$/);
  await expect(page.locator(".visual-loader").getByText("sales.csv",{exact:true})).toBeVisible();
});

test("mobile ranks a PDF pair for merging and offers no unrelated parser for unknown files",async({page})=>{
  await page.goto("/");
  const pdf=await PDFDocument.create();
  pdf.addPage();
  const buffer=Buffer.from(await pdf.save());
  await page.getByLabel("Choose files",{exact:true}).setInputFiles(["a.pdf","b.pdf"].map(name=>({name,mimeType:"application/pdf",buffer})));
  await expect(page.locator(".drop-matches button").first()).toHaveText("Merge PDF");
  await page.getByRole("button",{name:"Clear tray"}).click();
  await page.getByLabel("Choose files",{exact:true}).setInputFiles({name:"blob.bin",mimeType:"application/octet-stream",buffer:Buffer.from([0,1,2,3])});
  await expect(page.getByText(/Unrecognized format/)).toBeVisible();
  await expect(page.locator(".drop-matches button")).toHaveText(["ZIP Creator"]);
});

test("single PDF shows six ranked actions and keyboard expansion preserves access",async({page})=>{
  await page.goto("/");
  const pdf=await PDFDocument.create();
  pdf.addPage();
  await page.getByLabel("Choose files",{exact:true}).setInputFiles({name:"a.pdf",mimeType:"application/pdf",buffer:Buffer.from(await pdf.save())});
  await expect(page.locator(".drop-matches button").first()).toHaveText("PDF Editor");
  const visible=page.locator(".drop-matches button:visible");
  await expect(visible).toHaveCount(6);
  const open=page.getByRole("button",{name:/^Show all \d+ tools$/});
  const caption=await open.textContent();
  const total=Number(caption?.match(/\d+/)?.[0]);
  await expect(open).toHaveAttribute("aria-expanded","false");
  await open.focus();
  await open.press("Enter");
  await expect(visible).toHaveCount(total);
  const close=page.getByRole("button",{name:"Show fewer",exact:true});
  await expect(close).toHaveAttribute("aria-expanded","true");
  await close.press("Space");
  await expect(visible).toHaveCount(6);
});

test("phone homepage keeps file discovery and a full-width vertical sponsor stack only",async({page})=>{
  await page.goto("/");
  await expect(page.getByRole("heading",{name:"Find the right tool for your file"})).toBeVisible();
  await expect(page.getByRole("link",{name:"Browse all tools",exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:/Search \d+ tools by name or task/})).toBeVisible();
  await expect(page.getByRole("region",{name:"Quick actions"})).toBeHidden();
  await expect(page.getByRole("region",{name:"Browse by category"})).toBeHidden();
  await expect(page.getByRole("region",{name:"Workflows and community"})).toBeHidden();
  const board=page.getByRole("complementary",{name:"Sponsored placements"});
  await expect(board).toBeVisible();
  const geometry=await board.locator(".board-grid").evaluate(grid=>{
    const container=grid.getBoundingClientRect();
    return Array.from(grid.querySelectorAll(".ad-tile"), card=>{
      const rect=card.getBoundingClientRect();
      return {left:rect.left-container.left,width:rect.width,gridWidth:container.width,top:rect.top,bottom:rect.bottom};
    });
  });
  expect(geometry.length).toBeGreaterThan(1);
  for(const [i,card] of geometry.entries()){
    expect(Math.abs(card.left)).toBeLessThan(1);
    expect(Math.abs(card.width-card.gridWidth)).toBeLessThan(1);
    expect(card.bottom-card.top).toBeGreaterThanOrEqual(68);
    if(i)expect(card.top).toBeGreaterThanOrEqual(geometry[i-1].bottom);
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.setViewportSize({width:1280,height:900});
  await expect(page.getByRole("region",{name:"Quick actions"})).toBeVisible();
  await expect(page.getByRole("region",{name:"Browse by category"})).toBeVisible();
});
