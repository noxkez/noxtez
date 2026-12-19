import {expect,test} from "@playwright/test";
import {PDFDocument} from "pdf-lib";

test("Home previews a bounded escaped HTML snippet and locally renders a PDF first page",async({page})=>{
  await page.setViewportSize({width:390,height:850});
  await page.goto("/");
  const home=page.locator(".launchpad");
  const upload=home.locator("input[type=file]");
  await expect(home.getByRole("button",{name:"Choose files",exact:true})).toBeEnabled();
  const html='<!doctype html><html><p>Visible source</p><script>window.previewFixtureRan=true</script>'+
    "x".repeat(8200)+"NOT IN PREVIEW</html>";
  await upload.setInputFiles({name:"preview-test.html",mimeType:"text/html",buffer:Buffer.from(html)});
  const preview=home.getByTestId("document-file-preview");
  await expect(preview.locator("pre")).toHaveCount(0);
  await preview.getByRole("button",{name:"Preview source text"}).click();
  await expect(preview.locator("pre")).toContainText("<script>window.previewFixtureRan=true</script>");
  await expect(preview.locator("pre")).not.toContainText("NOT IN PREVIEW");
  await expect(preview.getByText(/only the first 8 KiB/)).toBeVisible();
  await expect(preview.locator("script")).toHaveCount(0);
  expect(await page.evaluate(()=>Reflect.get(window,"previewFixtureRan"))).toBeUndefined();

  await home.getByRole("button",{name:"Clear tray",exact:true}).click();
  await expect(home.getByRole("button",{name:"Choose files",exact:true})).toBeEnabled();
  const pdf=await PDFDocument.create();pdf.addPage([400,500]).drawText("Visible document");
  await upload.setInputFiles({name:"preview-test.pdf",mimeType:"application/pdf",buffer:Buffer.from(await pdf.save())});
  await expect(preview.getByRole("img",{name:"First page of the selected PDF"})).toHaveCount(0);
  await preview.getByRole("button",{name:"Preview first page",exact:true}).click();
  const image=preview.getByRole("img",{name:"First page of the selected PDF"});
  await expect(image).toBeVisible();
  await expect(image).toHaveAttribute("src",/^data:image\/png/);
  await expect.poll(()=>image.evaluate(node=>(node as HTMLImageElement).naturalHeight)).toBeGreaterThan(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
