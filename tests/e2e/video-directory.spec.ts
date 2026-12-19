import {expect,test} from "@playwright/test";
import {readFile} from "node:fs/promises";

test("Home detects video, lists the new tools, and keeps the same file after opening a tool and refreshing",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/");
  await expect(page.getByRole("button",{name:"Choose files",exact:true})).toBeEnabled();
  const file={name:"video-directory-fixture.webm",mimeType:"video/webm",buffer:await readFile("tests/fixtures/video-audio/tone.webm")};
  await page.getByLabel("Choose files",{exact:true}).setInputFiles(file);
  const group=page.getByRole("group",{name:"Tools for "+file.name});
  for(const title of ["Video Compressor","Resize Video","Mute Video","Extract Audio from Video","Video Metadata Viewer","Video Contact Sheet","Video Thumbnail Extractor","Video Clipper","Video Frame Capture"]){
    await expect(group.getByRole("button",{name:title,exact:true})).toBeVisible();
  }
  await group.getByRole("button",{name:"Video Compressor",exact:true}).click();
  await expect(page).toHaveURL(/\/tools\/video-compress$/);
  await expect(page.getByText(file.name,{exact:true})).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(/\/tools\/video-compress$/);
  await expect(page.getByText(file.name,{exact:true})).toBeVisible();
});
