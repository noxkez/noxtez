import {test,expect} from "@playwright/test";
import {readFile} from "node:fs/promises";
import {withWebmDuration} from "../../src/engine/video-clip";

test("Video Clipper downloads a real local WebM from the selected section",async({page})=>{
  await page.goto("/tools/video-clip");
  await expect(page.getByRole("heading",{name:"Video Clipper",exact:true})).toBeVisible();
  await page.locator("html[data-large]").waitFor();
  await page.getByRole("heading",{name:"Video Clipper",exact:true}).click();
  const bytes=await page.evaluate(async()=>{
    const canvas=document.createElement("canvas");canvas.width=128;canvas.height=72;
    const ctx=canvas.getContext("2d")!;
    const stream=canvas.captureStream(25);
    const audio=new AudioContext();
    await audio.resume();
    const destination=audio.createMediaStreamDestination();
    const tone=audio.createOscillator(),gain=audio.createGain();
    tone.frequency.value=440;gain.gain.value=.18;
    tone.connect(gain).connect(destination);tone.start();
    stream.addTrack(destination.stream.getAudioTracks()[0]);
    const recorder=new MediaRecorder(stream,{mimeType:"video/webm;codecs=vp8,opus"});
    const parts:Blob[]=[];
    recorder.ondataavailable=event=>parts.push(event.data);
    const stopped=new Promise(resolve=>{recorder.onstop=resolve;});
    const started=performance.now();
    function paint(){
      const t=performance.now()-started;
      ctx.fillStyle=t<600?"#ff0000":t<1800?"#00cc00":"#0000ff";ctx.fillRect(0,0,128,72);
    }
    paint();recorder.start();const tick=setInterval(paint,30);
    await new Promise(resolve=>setTimeout(resolve,2300));
    clearInterval(tick);recorder.stop();await stopped;stream.getTracks().forEach(track=>track.stop());await audio.close();
    return Array.from(new Uint8Array(await new Blob(parts).arrayBuffer()));
  });
  const input=await withWebmDuration(new Blob([new Uint8Array(bytes)],{type:"video/webm"}),2300);
  const selected=page.waitForEvent("filechooser");
  await page.getByRole("button",{name:"Choose a file",exact:true}).click();
  await (await selected).setFiles({name:"sample.webm",mimeType:"video/webm",buffer:Buffer.from(await input.arrayBuffer())});
  const start=page.getByLabel("Start (seconds)",{exact:true}),end=page.getByLabel("End (seconds)",{exact:true});
  const make=page.getByRole("button",{name:"Make WebM clip"});
  await expect(make).toBeEnabled();
  await start.fill("0.75");await end.fill("0.9");
  await make.click();
  await expect(page.getByText("Choose a clip between 0.5 and 30 seconds.")).toBeVisible();
  await end.fill("1.45");
  await make.click();
  await expect(page.getByRole("heading",{name:"Clip ready"})).toBeVisible({timeout:12_000});
  const out=page.locator('video[aria-label="Output clip"]');
  await expect.poll(()=>out.evaluate((v:HTMLVideoElement)=>v.readyState)).toBeGreaterThanOrEqual(2);
  const probe=await out.evaluate(async(v:HTMLVideoElement)=>{
    const c=document.createElement("canvas");c.width=v.videoWidth;c.height=v.videoHeight;
    const ctx=c.getContext("2d")!;ctx.drawImage(v,0,0);
    return {duration:v.duration,width:v.videoWidth,pixel:[...ctx.getImageData(60,30,1,1).data]};
  });
  expect(probe.width).toBe(128);expect(probe.duration).toBeGreaterThan(.48);expect(probe.duration).toBeLessThan(1.1);
  expect(probe.pixel[1]).toBeGreaterThan(120);
  expect(probe.pixel[0]).toBeLessThan(35);
  expect(probe.pixel[2]).toBeLessThan(35);
  await expect(page.getByText(/audio track included/)).toBeVisible();
  const peak=await out.evaluate(async(v:HTMLVideoElement)=>{
    const encoded=await (await fetch(v.currentSrc)).arrayBuffer();
    const context=new OfflineAudioContext(1,48_000,48_000);
    const decoded=await context.decodeAudioData(encoded);
    let peak=0;
    for(const sample of decoded.getChannelData(0))peak=Math.max(peak,Math.abs(sample));
    return peak;
  });
  expect(peak).toBeGreaterThan(.03);
  const pending=page.waitForEvent("download");
  await page.getByRole("button",{name:"Download WebM"}).click();
  const download=await pending;
  expect(download.suggestedFilename()).toBe("sample-clip.webm");
  expect([...((await readFile(await download.path())).subarray(0,4))]).toEqual([0x1a,0x45,0xdf,0xa3]);
});
