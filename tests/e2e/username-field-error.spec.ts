import {expect,test} from "@playwright/test";

test("a username conflict is attached to Username and only editing Username clears it",async({page})=>{
  let submissions=0;
  await page.route("**/api/community*",route=>{
    if(route.request().method()==="GET")return route.fulfill({json:{available:true,me:null}});
    submissions++;
    return route.fulfill({status:409,json:{error:submissions===1?"That username is already taken.":"You can change your username once every seven days."}});
  });
  await page.goto("/");
  await page.getByRole("button",{name:"Profile and settings",exact:true}).click();
  const dialog=page.getByRole("dialog",{name:"Profile",exact:true});
  const username=dialog.getByRole("textbox",{name:"Username",exact:true});
  const displayName=dialog.getByRole("textbox",{name:"Display name",exact:true});
  const create=dialog.getByRole("button",{name:"Create identity",exact:true});
  const field=dialog.locator(".field").filter({has:page.getByRole("textbox",{name:"Username",exact:true})});
  await username.fill("already_taken");
  await create.click();
  const conflict=field.getByRole("alert");
  await expect(conflict).toHaveText("This username is not available. Choose another one.");
  await expect(dialog.locator("input[aria-label='Username'] + #username-error")).toBeVisible();
  await expect(username).toHaveAttribute("aria-invalid","true");
  await expect(username).toHaveAttribute("aria-describedby",/username-error/);
  await displayName.fill("Different display name");
  await expect(conflict).toBeVisible();
  await username.fill("another_name");
  await expect(conflict).toHaveCount(0);
  await expect(username).toHaveAttribute("aria-invalid","false");
  await create.click();
  const other=dialog.getByRole("alert");
  await expect(other).toHaveText("You can change your username once every seven days.");
  await expect(field.getByRole("alert")).toHaveCount(0);
  await username.fill("third_name");
  await expect(other).toBeVisible();
});
