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
