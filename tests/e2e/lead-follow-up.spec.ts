import {expect,test} from "@playwright/test";
import {readFile} from "node:fs/promises";

test("lead planner maps a CRM export and downloads only the visible queue and private calendar counts",async({page})=>{
  await page.setViewportSize({width:360,height:800});
  await page.goto("/tools/lead-follow-up");
  await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
  const csv=[
    "Lead Name;Next Follow-up;Lead Status;Next Action","Asha;2026-05-01;Qualified;Check quote",
    "Ravi;2026-05-02;New;Confirm budget","Mina;2026-05-05;New;Submit draft","Christa;2026-05-01;Do not contact;Ignore",
  ].join("\n");
  await page.getByLabel("Open local file",{exact:true}).setInputFiles({name:"crm-leads.csv",mimeType:"application/vnd.ms-excel",buffer:Buffer.from(csv)});
  await page.getByLabel("Review date",{exact:true}).fill("2026-05-02");
  const queue=page.getByRole("region",{name:"Follow-up queue",exact:true});
  await expect(queue.getByText("Asha",{exact:true})).toBeVisible();
  await expect(queue.getByText("Ravi",{exact:true})).toBeVisible();
  await expect(queue.getByText("Mina",{exact:true})).toHaveCount(0);
  await expect(queue.getByText("Christa",{exact:true})).toHaveCount(0);
  await queue.getByRole("button",{name:"Mark Asha reviewed",exact:true}).click();
  await expect(queue.getByText("Asha",{exact:true})).toHaveCount(0);
  await queue.getByRole("button",{name:"Undo all reviewed marks",exact:true}).click();
  await expect(queue.getByText("Asha",{exact:true})).toBeVisible();
  await queue.getByRole("button",{name:"Next 7 days + overdue",exact:true}).click();
  await expect(queue.getByText("Mina",{exact:true})).toBeVisible();
  const [csvFile]=await Promise.all([page.waitForEvent("download"),queue.getByRole("button",{name:"Download queue CSV",exact:true}).click()]);
  const queued=await readFile(await csvFile.path(),"utf8");
  expect(queued).toMatch(/Asha,2026-05-01,Qualified,Check quote,Overdue/);
  expect(queued).not.toContain("Christa");
  const [icalFile]=await Promise.all([page.waitForEvent("download"),queue.getByRole("button",{name:"Download calendar reminders",exact:true}).click()]);
  const events=await readFile(await icalFile.path(),"utf8");
  expect(events).toContain("DTSTART;VALUE=DATE:20260502");
  expect(events).toContain("SUMMARY:2 lead follow-ups");
  expect(events).not.toContain("Asha");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
