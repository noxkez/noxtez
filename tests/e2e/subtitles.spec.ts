import {test,expect} from "@playwright/test";
import {readFile} from "node:fs/promises";

test("Subtitle Studio imports and downloads a shifted subtitle file on mobile",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/tools/subtitle-studio");
  await expect(page.getByRole("heading",{name:"Subtitle Studio",exact:true})).toBeVisible();
  const file = page.getByLabel("Subtitle file (.srt or .vtt)",{exact:true});
  await expect(file).toBeEnabled();
  await file.setInputFiles({name:"captions.srt",mimeType:"application/x-subrip",buffer:Buffer.from("1\n00:00:01,250 --> 00:00:04,000\nతెలుగు • ಕನ್ನಡ • हिन्दी • தமிழ்\n")});
  await expect(page.getByRole("textbox",{name:"Subtitle text",exact:true})).toHaveValue(/తెలుగు • ಕನ್ನಡ • हिन्दी • தமிழ்/);
  const offset = page.getByLabel("Timing offset (milliseconds)",{exact:true});
  const submit = page.getByRole("button",{name:"Convert subtitles",exact:true});
  await offset.fill("-1251");
  await submit.click();
  await expect(page.locator(".visual-studio").getByRole("alert")).toContainText("before 00:00:00");
  await offset.fill("-1250");
  await submit.click();
  const output = "WEBVTT\n\n1\n00:00:00.000 --> 00:00:02.750\nతెలుగు • ಕನ್ನಡ • हिन्दी • தமிழ்\n";
  await expect(page.getByRole("textbox",{name:"Converted subtitles",exact:true})).toHaveValue(output);
  await expect(page.getByRole("heading",{name:"Caption quality review"})).toBeVisible();
  const pending = page.waitForEvent("download");
  await page.getByRole("button",{name:"Download VTT",exact:true}).click();
  const saved = await pending;
  expect(saved.suggestedFilename()).toBe("captions.vtt");
  expect(await readFile(await saved.path(),"utf8")).toBe(output);
});
