import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { expect,test } from "@playwright/test";

// FFmpeg fixtures: blue VP8 clips; tone adds a 440 Hz mono Opus track.
const fixture=(name:string)=>resolve(process.cwd(),"tests/fixtures/video-audio",name);

test("extracts real audible video audio to valid PCM WAV locally",async({page})=>{
 const outbound:string[]=[];
 page.on("request",request=>{const url=new URL(request.url());if(url.protocol.startsWith("http")&&url.hostname!=="127.0.0.1"&&url.hostname!=="localhost")outbound.push(url.origin);});
 await page.goto("/tools/video-extract-audio");
 const panel=page.getByRole("region",{name:"Extract audio from video"});
 const input=page.locator('input[type="file"]');
 await input.setInputFiles(fixture("tone.webm"));
 const extract=page.getByRole("button",{name:"Extract audio",exact:true});
 await expect(extract).toBeEnabled();
 await extract.click();
 const download=page.getByRole("button",{name:"Download WAV"});
 await expect(download).toBeVisible();
 await expect(page.getByLabel("Extracted audio")).toHaveAttribute("src",/^blob:/);
 const pending=page.waitForEvent("download");
 await download.click();
 const wav=await pending;
 expect(wav.suggestedFilename()).toBe("tone-audio.wav");
 const bytes=await readFile((await wav.path())!);
 expect(bytes.toString("ascii",0,4)).toBe("RIFF");
 expect(bytes.toString("ascii",8,12)).toBe("WAVE");
 expect(bytes.readUInt16LE(20)).toBe(1);
 expect(bytes.readUInt16LE(22)).toBe(1);
 expect(bytes.readUInt32LE(24)).toBe(48_000);
 expect(bytes.readUInt16LE(34)).toBe(16);
 expect(bytes.readUInt32LE(40)).toBe(bytes.length-44);
 expect(bytes.length).toBeGreaterThan(24_000);
 const samples=new Int16Array(bytes.length/2-22);
 for(let i=0;i<samples.length;i++)samples[i]=bytes.readInt16LE(44+i*2);
 expect(samples.some(value=>Math.abs(value)>500)).toBe(true);
 expect(outbound).toEqual([]);

 await input.setInputFiles(fixture("silent.webm"));
 await expect(download).toHaveCount(0);
 await extract.click();
 await expect(panel.getByRole("alert")).toContainText("No usable audio was decoded");
 await expect(download).toHaveCount(0);
 await input.setInputFiles(fixture("too-long.webm"));
 await expect(extract).toBeEnabled();
 await extract.click();
 await expect(panel.getByRole("alert")).toContainText("60 seconds or shorter");
 await expect(download).toHaveCount(0);
});
