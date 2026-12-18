import {expect,test} from "@playwright/test";

test("AI Usage Log Analyzer imports CSV and exports grouped local totals on mobile",async({page})=>{
  await page.setViewportSize({width:390,height:820});
  await page.goto("/tools/ai-usage-log");
  await expect(page.getByRole("heading",{name:"AI Usage Log Analyzer",exact:true})).toBeVisible();
  const csv="timestamp,model,inputTokens,outputTokens,latencyMs,status,costUsd\n2026-03-09,m1,70,30,100,error,0.000005";
  await page.getByLabel("Choose usage log file").setInputFiles({name:"usage.csv",mimeType:"text/csv",buffer:Buffer.from(csv)});
  await page.getByLabel("Budget (USD, optional)",{exact:true}).fill("0.000004");
  await page.getByRole("button",{name:"Analyze usage"}).click();
  await expect(page.getByRole("status").filter({hasText:"100 total tokens"})).toBeVisible();
  await expect(page.getByText("Recorded spend exceeds budget.")).toBeVisible();
  await expect(page.getByRole("row").filter({hasText:"m1"})).toContainText("100 ms");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const download=page.waitForEvent("download");
  await page.getByRole("button",{name:"Download JSON report"}).click();
  expect((await download).suggestedFilename()).toBe("ai-usage-summary.json");
});
