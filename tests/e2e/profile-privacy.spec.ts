import { test,expect } from "@playwright/test";

test("profile photo stays in this browser and claim conflicts ignore case",async ({page,browser}) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto("/");
  const profile = page.getByRole("button",{name:"Profile and settings",exact:true});
  await profile.click();
  const dialog=page.getByRole("dialog",{name:"Profile",exact:true});
  const username = "LocalPortrait_" + Date.now().toString(36);
  await dialog.getByRole("textbox",{name:"Username",exact:true}).fill(username);
  const buffer = await page.evaluate(() => {
    const canvas=document.createElement("canvas"); canvas.width=32; canvas.height=32;
    const ctx=canvas.getContext("2d")!; ctx.fillStyle="#3342bb";ctx.fillRect(0,0,32,32);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await dialog.getByLabel("Choose profile picture").setInputFiles({name:"profile.png",mimeType:"image/png",buffer:Buffer.from(buffer,"base64")});
  await expect(dialog.locator(".profile-preview img.avatar")).toHaveAttribute("src",/^data:image\/jpeg;base64,/);
  const request=page.waitForRequest(request=>request.method()==="POST" && new URL(request.url()).pathname==="/api/community");
  const response=page.waitForResponse(response=>response.request().method()==="POST" && new URL(response.url()).pathname==="/api/community");
  await dialog.getByRole("button",{name:"Create identity"}).click();
  expect((await request).postDataJSON()).toEqual({room:"general",username,display_name:username,bio:"",avatar:"violet",action:"create"});
  const created=await response;
  expect(created.status()).toBe(201);
  const {me}=await created.json();
  expect(me.username).toBe(username.toLowerCase());
  expect(me.avatar).toBe("violet");
  await expect(dialog).toBeHidden();
  await expect(profile.locator("img.avatar")).toHaveAttribute("src",/^data:image\/jpeg;base64,/);
  await page.reload();
  await expect(profile.locator("img.avatar")).toHaveAttribute("src",/^data:image\/jpeg;base64,/);

  const visitor=await browser.newContext();
  try {
    const origin=new URL(page.url()).origin;
    const other=await visitor.newPage();
    await other.goto(origin+"/community/profile/"+username.toUpperCase());
    await expect(other.locator(".profile-card span.avatar")).toBeVisible();
    await expect(other.locator(".profile-card img.avatar")).toHaveCount(0);
    expect((await other.request.get(origin+"/api/community/avatar?id="+me.id)).status()).toBe(404);
    const duplicate=await other.request.post(origin+"/api/community",{headers:{Origin:origin},data:{action:"create",username:username.toUpperCase(),display_name:"Second claim",avatar:"rose",bio:""}});
    expect(duplicate.status()).toBe(409);
    expect((await duplicate.json()).error).toMatch(/already taken/i);
    const hostile=await page.request.post(origin+"/api/community",{headers:{Origin:origin},data:{action:"edit",username,display_name:username,avatar:"data:image/jpeg;base64,AAAA",bio:""}});
    expect(hostile.status()).toBe(400);
    expect((await hostile.json()).error).toMatch(/stay in your browser/i);
  } finally { await visitor.close(); }

  await profile.click();
  await dialog.getByRole("button",{name:"Remove photo"}).click();
  await dialog.getByRole("button",{name:"Save profile"}).click();
  await expect(dialog).toBeHidden();
  await expect(profile.locator("span.avatar")).toBeVisible();
  await page.reload();
  await expect(profile.locator("span.avatar")).toBeVisible();
});
