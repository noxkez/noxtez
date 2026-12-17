import {expect,test} from "@playwright/test";
test("CSV studio pivots sample on mobile and exports without paid services",async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto("/tools/csv-reshape");
 await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
 await page.getByRole("button",{name:"Try sample"}).click();
 await page.getByLabel("Group rows by").selectOption("0");
 await page.getByLabel("Create columns from").selectOption("1");
 await page.getByLabel("Sum values from").selectOption("2");
 await page.getByRole("button",{name:"Pivot CSV",exact:true}).click();
 await expect(page.getByRole("cell",{name:"0.3",exact:true})).toBeVisible();
 const pending=page.waitForEvent("download");
 await page.getByRole("button",{name:"Download full CSV"}).click();
 expect((await pending).suggestedFilename()).toBe("reshaped.csv");
});
