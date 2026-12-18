import {expect,test} from "@playwright/test";

test("regional inspector preserves scripts and shows invisible positions on mobile",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/tools/regional-text");
  await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
  await page.getByRole("textbox",{name:"Text to inspect",exact:true}).fill("తెలుగు தமிழ்\nA\u0301\u200d");
  await page.getByRole("button",{name:"Inspect text",exact:true}).click();
  const result=page.getByRole("region",{name:"Text inspection results",exact:true});
  await expect(result.getByText(/Mixed scripts found/)).toBeVisible();
  await expect(result.getByRole("cell",{name:"U+200D",exact:true})).toBeVisible();
  await expect(result.getByRole("textbox",{name:"Normalized text",exact:true})).toHaveValue("తెలుగు தமிழ்\nÁ\u200d");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
