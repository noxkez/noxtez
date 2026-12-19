import {devices,expect,test,type Page} from "@playwright/test";

test.use({...devices["Pixel 7"],serviceWorkers:"block"});
const checkbox=(page:Page)=>page.getByRole("checkbox",{name:"Keep a browser copy for this tool"});
const dimensions=(page:Page)=>page.getByLabel("Target pixels (1–4096)");
const edge=(page:Page)=>page.locator(".processor-input select");

test("explicit file recovery survives a new tab and elapsed days, without rerunning or reviving cleared copies",async({page,context})=>{
  const path="/tools/image-resize";
  const epoch=Date.UTC(new Date().getUTCFullYear(),6,1);
  await page.clock.install({time:epoch});
  await page.goto(path);
  await expect(checkbox(page)).toBeEnabled();
  const bytes=await page.evaluate(()=>{
    const canvas=document.createElement("canvas");canvas.width=80;canvas.height=40;
    const c=canvas.getContext("2d")!;c.fillStyle="purple";c.fillRect(0,0,80,40);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const data=Buffer.from(bytes,"base64");
  const picture={name:"recovery-purple.png",mimeType:"image/png",buffer:data};
  await page.getByLabel("Open local file").setInputFiles(picture);
  await expect(page.getByText(picture.name)).toBeVisible();
  await page.reload();
  await expect(checkbox(page)).toBeEnabled();
  await expect(page).toHaveURL(path);
  await expect(page.getByText(picture.name)).toBeVisible();
  await expect(checkbox(page)).not.toBeChecked();
  const fresh=await context.newPage();
  await fresh.goto(path);
  await expect(checkbox(fresh)).toBeEnabled();
  await expect(fresh.getByText(picture.name)).toHaveCount(0);
  await fresh.close();

  await page.goto("/");
  await page.getByLabel("Choose files",{exact:true}).setInputFiles(picture);
  await page.getByRole("button",{name:"Image Resizer",exact:true}).click();
  await expect(page).toHaveURL(/\/tools\/image-resize$/);
  await expect(page.getByText(picture.name)).toBeVisible();
  await expect(checkbox(page)).not.toBeChecked();
  await page.reload();
  await expect(page).toHaveURL(path);
  await expect(page.getByText(picture.name)).toBeVisible();
  await dimensions(page).fill("64");
  await expect(edge(page)).toHaveCount(1);
  await edge(page).selectOption("Height",{timeout:5000});
  await checkbox(page).click();
  await expect(page.getByText("Browser copy saved on this device.")).toBeVisible();

  const other=await context.newPage();
  await other.clock.install({time:epoch+31*86_400_000});
  await other.goto(path);
  await expect(checkbox(other)).toBeChecked();
  await expect(other.getByText(picture.name)).toBeVisible();
  await expect(dimensions(other)).toHaveValue("64");
  await expect(edge(other)).toHaveValue("Height");
  await expect(other.getByText("Your result will appear here.")).toBeVisible();
  await checkbox(other).click();
  await expect(other.getByText(/Browser copy removed. Your file can still be recovered in this tab/)).toBeVisible();
  await other.reload();
  await expect(other.getByText(picture.name)).toBeVisible();
  await expect(checkbox(other)).not.toBeChecked();
  await other.getByRole("button",{name:"Remove "+picture.name}).click();
  await other.reload();
  await expect(checkbox(other)).toBeEnabled();
  await expect(other.getByText(picture.name)).toHaveCount(0);

  await page.bringToFront();
  await dimensions(page).fill("40");
  await expect(page.getByText(/changed or was cleared in another tab/)).toBeVisible();
  await expect(checkbox(page)).not.toBeChecked();
  await page.reload();
  await expect(checkbox(page)).toBeEnabled();
  await expect(page.getByText(picture.name)).toHaveCount(0);
});

test("recognizable credentials entered after opt-in do not overwrite the saved text copy",async({page})=>{
  await page.goto("/tools/json-format");
  await expect(checkbox(page)).toBeEnabled();
  const source=page.getByRole("textbox",{name:"Source text"});
  await source.fill('{"resume":42}');
  await checkbox(page).click();
  await expect(page.getByText("Browser copy saved on this device.")).toBeVisible();
  await source.fill('{"apiKey":"fake-test-only-credential"}');
  await expect(page.getByText(/looks like it contains credentials/)).toBeVisible();
  await page.reload();
  await expect(source).toHaveValue('{"resume":42}');
  await expect(checkbox(page)).toBeChecked();
  await page.goto("/tools/hash");
  await expect(checkbox(page)).toHaveCount(0);
});
