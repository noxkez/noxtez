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


test("Subtitle Studio corrects drift, edits one cue and downloads the complete QA CSV",async({page})=>{
  await page.goto("/tools/subtitle-studio");
  const source=page.getByRole("textbox",{name:"Subtitle text",exact:true});
  await expect(source).toBeEnabled();
  await source.fill("1\n00:00:01,000 --> 00:00:02,000\nಕನ್ನಡ\n\n2\n00:00:03,000 --> 00:00:04,000\nతెలుగు • हिन्दी • தமிழ்");
  await page.getByRole("combobox",{name:/^Timing adjustment/}).selectOption("anchors");
  await page.getByLabel("First caption time",{exact:true}).fill("00:00:01.000");
  await page.getByLabel("First matching video time",{exact:true}).fill("00:00:02.000");
  await page.getByLabel("Second caption time",{exact:true}).fill("00:00:04.000");
  await page.getByLabel("Second matching video time",{exact:true}).fill("00:00:06.000");
  await page.getByRole("button",{name:"Convert subtitles",exact:true}).click();
  const out=page.getByRole("textbox",{name:"Converted subtitles",exact:true});
  await expect(out).toHaveValue(/00:00:04.667 --> 00:00:06.000\nతెలుగు • हिन्दी • தமிழ்/);
  await page.getByRole("button",{name:"Next cue",exact:true}).click();
  const end=page.getByRole("textbox",{name:"Cue end",exact:true});
  await expect(end).toHaveValue("00:00:06.000");
  await end.fill("00:00:04.500");
  await page.getByRole("button",{name:"Apply cue times",exact:true}).click();
  await expect(page.getByRole("region",{name:"Cue timing editor"}).getByRole("alert")).toContainText("end must follow start");
  await end.fill("00:00:05.000");
  await page.getByRole("button",{name:"Apply cue times",exact:true}).click();
  await expect(out).toHaveValue(/00:00:04.667 --> 00:00:05.000\nతెలుగు • हिन्दी • தமிழ்/);
  const pending=page.waitForEvent("download");
  await page.getByRole("button",{name:"Download full QA CSV",exact:true}).click();
  const exported=await pending;
  expect(exported.suggestedFilename()).toBe("subtitles-caption-review.csv");
  expect(await readFile(await exported.path(),"utf8")).toMatch(/2,00:00:04.667,00:00:05.000,333,"Short cue: 333 ms/);
  await page.getByRole("button",{name:"Reset this cue",exact:true}).click();
  await expect(out).toHaveValue(/00:00:04.667 --> 00:00:06.000\nతెలుగు • हिन्दी • தமிழ்/);
});
