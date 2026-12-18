import {test,expect} from "@playwright/test";

test("résumé keyword evidence shows a literal match and a missing phrase",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/tools/resume-keyword-evidence");
  await expect(page.getByRole("heading",{name:"Résumé Keyword Evidence",exact:true})).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
  await page.getByRole("textbox",{name:"Job description",exact:true}).fill("SQL and PostgreSQL reporting");
  await page.getByRole("textbox",{name:"Your résumé text",exact:true}).fill("Built reports in Postgres and NoSQL");
  await page.getByRole("textbox",{name:"Terms to verify (one per line)",exact:true}).fill("SQL\nPostgreSQL | Postgres");
  await page.getByRole("button",{name:"Find keyword evidence",exact:true}).click();
  const result=page.getByRole("region",{name:"Keyword evidence",exact:true});
  await expect(result.getByRole("status")).toContainText("2 terms checked");
  await expect(result.getByText("Not found",{exact:true})).toHaveCount(1);
  await expect(result.getByText(/Built reports in Postgres/)).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test("interview practice changes prompts, times answers and retains notes per prompt",async({page})=>{
  await page.goto("/tools/interview-practice");
  await expect(page.getByRole("heading",{name:"Interview Practice",exact:true})).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
  await page.getByRole("combobox",{name:"Practice track",exact:true}).selectOption("Data and analytics");
  await expect(page.getByRole("heading",{name:/report seemed wrong/})).toBeVisible();
  await page.getByRole("textbox",{name:"Action",exact:true}).fill("I reconciled duplicate order IDs.");
  await page.getByRole("button",{name:"Start timer",exact:true}).click();
  await expect(page.getByRole("timer")).not.toHaveText("0:00");
  await page.getByRole("button",{name:"Pause timer",exact:true}).click();
  await page.getByRole("button",{name:"Next prompt",exact:true}).click();
  await expect(page.getByRole("timer")).toHaveText("0:00");
  await expect(page.getByRole("textbox",{name:"Action",exact:true})).toHaveValue("");
  await page.getByRole("button",{name:"Previous prompt",exact:true}).click();
  await expect(page.getByRole("textbox",{name:"Action",exact:true})).toHaveValue("I reconciled duplicate order IDs.");
});
