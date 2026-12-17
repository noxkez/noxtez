import {expect,test} from "@playwright/test";
import {PDFDocument} from "pdf-lib";

test.use({viewport:{width:390,height:844},hasTouch:true});
test("mobile selects a CSV and hands it to the locally running CSV Studio",async({page})=>{
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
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
  await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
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
  await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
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



test("phone stacks ads while wide homepage keeps tools left and two sponsor columns right",async({page})=>{
  for(const width of [390,1440]){
    const phone=width===390;
    await page.setViewportSize({width,height:900});
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
    const drop=page.locator(".launchpad");
    await expect(drop.getByRole("heading",{level:1})).toBeVisible();
    await expect(drop.getByRole("link",{name:"Browse all tools",exact:true})).toBeVisible();
    for(const name of ["Quick actions","Browse by category","Workflows and community"]){
      const section=page.getByRole("region",{name});
      if(phone)await expect(section).toBeHidden(); else await expect(section).toBeVisible();
    }
    const board=page.getByRole("complementary",{name:"Sponsored placements"});
    await expect(board).toBeVisible();
    const dropBox=(await drop.boundingBox())!;
    const boardBox=(await board.boundingBox())!;
    if(phone)expect(boardBox.y).toBeGreaterThanOrEqual(dropBox.y+dropBox.height);
    else{
      expect(boardBox.x).toBeGreaterThanOrEqual(dropBox.x+dropBox.width);
      expect(Math.abs(boardBox.y-dropBox.y)).toBeLessThan(1);
      expect(Math.abs((await page.getByRole("region",{name:"Quick actions"}).boundingBox())!.x-dropBox.x)).toBeLessThan(1);
    }
    const layout=await board.locator(".board-grid").evaluate(node=>{
      const parent=node.getBoundingClientRect();
      return {width:parent.width, columns:getComputedStyle(node).gridTemplateColumns.split(" ").length,
        cards:Array.from(node.querySelectorAll(".ad-tile"), card=>{
          const rect=card.getBoundingClientRect();
          return {left:rect.left-parent.left,width:rect.width,top:rect.top,bottom:rect.bottom};
        })};
    });
    expect(layout.cards.length).toBeGreaterThan(1);
    expect(layout.columns).toBe(phone?1:2);
    for(const [i,card] of layout.cards.entries()){
      expect(card.bottom-card.top).toBeGreaterThanOrEqual(68);
      if(phone){
        expect(Math.abs(card.left)).toBeLessThan(1);
        expect(Math.abs(card.width-layout.width)).toBeLessThan(1);
        if(i)expect(card.top).toBeGreaterThanOrEqual(layout.cards[i-1].bottom);
      }else{
        expect(card.width).toBeLessThan(layout.width/2);
        if(i%2===1){
          expect(card.left).toBeGreaterThan(layout.cards[i-1].left);
          expect(Math.abs(card.top-layout.cards[i-1].top)).toBeLessThan(1);
        }
      }
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
});


test("mobile suggests Append CSV Files and stages both CSVs in order",async({page})=>{
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
  await page.getByLabel("Choose files",{exact:true}).setInputFiles([
    {name:"north.csv",mimeType:"text/csv",buffer:Buffer.from("ID,Region\n01,北")},
    {name:"south.csv",mimeType:"text/csv",buffer:Buffer.from("Region,ID\n南,02")}
  ]);
  await expect(page.locator(".drop-matches button").first()).toHaveText("Append CSV Files");
  await page.getByRole("button",{name:"Append CSV Files",exact:true}).click();
  await expect(page).toHaveURL(/\/tools\/csv-append$/);
  await page.getByRole("button",{name:"Append CSV files",exact:true}).click();
  await expect(page.getByText("2 data rows in 1 file.")).toBeVisible();
});
