import { expect,test } from "@playwright/test";

test("Prompt Output Eval compares imported files, prices only supplied tokens, and exports report",async({page})=>{
  await page.setViewportSize({width:390,height:820});
  await page.goto("/tools/prompt-output-eval");
  await expect(page.getByRole("heading",{name:"Prompt Output Eval",exact:true})).toBeVisible();
  const input=[{id:"synthetic-order",rule:{type:"exact",value:"closed"},baseline:{text:"open",inputTokens:1000,outputTokens:500},candidate:{text:"closed",inputTokens:900,outputTokens:300}}];
  await page.getByLabel("Choose JSON test cases").setInputFiles({name:"eval-cases.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(input))});
  await page.getByLabel("Baseline input price").fill("2");
  await page.getByLabel("Baseline output price").fill("4");
  await page.getByRole("button",{name:"Compare outputs"}).click();
  await expect(page.getByRole("status").filter({hasText:"Candidate: 1/1 passed"})).toBeVisible();
  await expect(page.getByText("$0.004 (1/1 cases with an estimate)")).toBeVisible();
  await expect(page.getByText("Not estimated (0/1 cases with an estimate)")).toBeVisible();
  await expect(page.getByRole("row").filter({hasText:"synthetic-order"})).toContainText("Fail");
  await expect(page.getByRole("row").filter({hasText:"synthetic-order"})).toContainText("Pass");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const promise=page.waitForEvent("download");
  await page.getByRole("button",{name:"Download report"}).click();
  expect((await promise).suggestedFilename()).toBe("prompt-eval-report.json");
});
