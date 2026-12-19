import {expect,test,type Page} from "@playwright/test";
import {readFile} from "node:fs/promises";
import {unzipSync} from "fflate";
async function open(page:Page,id:string,buffer:Buffer){
  await page.goto("/tools/"+id);
  const pick=page.waitForEvent("filechooser");
  await page.getByRole("button",{name:"Choose a file",exact:true}).click();
  await (await pick).setFiles({name:"color-bars.webm",mimeType:"video/webm",buffer});
}
async function download(page:Page,name:string){
  const pending=page.waitForEvent("download");
  await page.getByRole("button",{name,exact:true}).click();
  const downloaded=await pending;
  return {name:downloaded.suggestedFilename(),bytes:await readFile(await downloaded.path())};
}

test("video metadata, contact sheet and thumbnails export real local artifacts",async({page})=>{
  const buffer=await readFile("tests/fixtures/video-inspection/color-bars.webm");
  await open(page,"video-metadata",buffer);
  const report=await download(page,"Download metadata JSON");
  expect(report.name).toBe("color-bars-metadata.json");
  expect(JSON.parse(report.bytes.toString("utf8"))).toMatchObject({duration:1.6,width:128,height:72,bytes:buffer.length,mime:"video/webm"});

  await open(page,"video-contact-sheet",buffer);
  await page.getByLabel("Frames",{exact:true}).fill("2");
  await page.getByRole("button",{name:"Create contact sheet",exact:true}).click();
  await expect(page.getByRole("img",{name:"Video contact sheet with timestamped frames"})).toBeVisible();
  const sheet=await download(page,"Download contact sheet PNG");
  expect(sheet.name).toBe("color-bars-contact-sheet.png");
  expect(sheet.bytes.subarray(0,8).toString("hex")).toBe("89504e470d0a1a0a");
  expect(sheet.bytes.readUInt32BE(16)).toBeGreaterThan(256);

  await open(page,"video-thumbnails",buffer);
  await page.getByLabel("Frames",{exact:true}).fill("2");
  await page.getByRole("button",{name:"Extract thumbnails",exact:true}).click();
  const zip=await download(page,"Download thumbnails ZIP");
  expect(zip.name).toBe("color-bars-thumbnails.zip");
  const frames=Object.entries(unzipSync(zip.bytes));
  expect(frames.map(([name])=>name)).toEqual(["frame-01-00-00-00.400.png","frame-02-00-00-01.200.png"]);
  const colors=await page.evaluate(async(entries)=>{
    return Promise.all(entries.map(async bytes=>{
      const bitmap=await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:"image/png"}));
      const canvas=document.createElement("canvas");canvas.width=bitmap.width;canvas.height=bitmap.height;
      const ctx=canvas.getContext("2d")!;ctx.drawImage(bitmap,0,0);
      const result=Array.from(ctx.getImageData(64,36,1,1).data);
      bitmap.close();return result;
    }));
  },frames.map(([,bytes])=>Array.from(bytes)));
  expect(colors[0][0]-colors[0][2]).toBeGreaterThan(100);
  expect(colors[1][2]-colors[1][0]).toBeGreaterThan(100);
});
