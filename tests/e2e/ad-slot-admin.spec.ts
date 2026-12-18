import { expect,test } from "@playwright/test";

test("owner can add ad slots and the new capacity appears on the homepage",async ({page}) => {
  await page.goto("/owner");
  await page.getByLabel("Owner email").fill("owner@example.test");
  await page.getByLabel("Password",{exact:true}).fill("synthetic-password-owner-test");
  await page.getByLabel("Authenticator code").fill("123456");
  await page.getByRole("button",{name:"Sign in",exact:true}).click();
  await page.getByRole("button",{name:"Sponsors",exact:true}).click();
  const form=page.getByRole("form",{name:"Homepage ad slots"});
  const capacity=form.getByLabel("Homepage slots (0–24)");
  await expect(capacity).toBeVisible();
  const original=Number(await capacity.inputValue());
  expect(original).toBeLessThan(24);
  try {
    await form.getByRole("button",{name:"Add ad slot"}).click();
    await expect(capacity).toHaveValue(String(original+1));
    const visitor=await page.context().newPage();
    try {
      await visitor.goto("/");
      await expect(visitor.getByRole("complementary",{name:"Sponsored placements"}).locator(".ad-tile")).toHaveCount(original+1);
    } finally { await visitor.close(); }
  } finally {
    await capacity.fill(String(original));
    await form.getByRole("button",{name:"Update slots"}).click();
    await expect(form.getByText(original + (original === 1 ? " slot" : " slots") + " on the homepage.",{exact:false})).toBeVisible();
  }
});
