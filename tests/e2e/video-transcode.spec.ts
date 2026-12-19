import {test,expect,type Page} from "@playwright/test";
import {readFile} from "node:fs/promises";
import {withWebmDuration} from "../../src/engine/video-clip";
import {readVideoWebmTracks} from "../../src/engine/video-transcode";

test.use({serviceWorkers:"block"});

async function source(page:Page,audio:boolean){
  await page.getByRole("heading",{level:1}).click();
  const bytes=await page.evaluate(async audio=>{
    const canvas=document.createElement("canvas");canvas.width=640;canvas.height=360;
    const ctx=canvas.getContext("2d")!;
    const stream=canvas.captureStream(25);
    const context=audio?new AudioContext():undefined;
    if(context){
      await context.resume();
      const destination=context.createMediaStreamDestination();
      const tone=context.createOscillator(),gain=context.createGain();
      tone.frequency.value=440;gain.gain.value=.2;tone.connect(gain).connect(destination);tone.start();
      stream.addTrack(destination.stream.getAudioTracks()[0]);
    }
    const recorder=new MediaRecorder(stream,{mimeType:audio?"video/webm;codecs=vp8,opus":"video/webm;codecs=vp8",videoBitsPerSecond:4_000_000});
    const parts:Blob[]=[];
    recorder.ondataavailable=event=>parts.push(event.data);
    const stopped=new Promise(resolve=>{recorder.onstop=resolve;});
    const image=ctx.createImageData(640,360);
    let seed=0x30495;
    function paint(){
      for(let i=0;i<image.data.length;i+=4){
        seed=(Math.imul(seed,1_664_525)+1_013_904_223)>>>0;
        image.data[i]=seed>>>24;image.data[i+1]=(seed>>>16)&255;image.data[i+2]=seed&255;image.data[i+3]=255;
      }
      ctx.putImageData(image,0,0);
    }
    paint();recorder.start();
    const tick=setInterval(paint,40);
    await new Promise(resolve=>setTimeout(resolve,2000));
    clearInterval(tick);recorder.stop();await stopped;
    stream.getTracks().forEach(track=>track.stop());
    if(context)await context.close();
    return [...new Uint8Array(await new Blob(parts).arrayBuffer())];
  },audio);
  const input=await withWebmDuration(new Blob([new Uint8Array(bytes)],{type:"video/webm"}),2000);
  return {name:audio?"source-audio.webm":"source-silent.webm",mimeType:"video/webm",buffer:Buffer.from(await input.arrayBuffer())};
}

async function download(page:Page){
  await expect(page.getByRole("heading",{name:"WebM ready"})).toBeVisible({timeout:20_000});
  const output=page.getByLabel("Output video",{exact:true});
  await expect.poll(()=>output.evaluate((node:HTMLVideoElement)=>node.readyState)).toBeGreaterThanOrEqual(1);
  const metadata=await output.evaluate((video:HTMLVideoElement)=>({width:video.videoWidth,height:video.videoHeight,time:video.duration}));
  expect(metadata.time).toBeGreaterThan(1.6);
  expect(metadata.time).toBeLessThan(2.6);
  const pending=page.waitForEvent("download");
  await page.getByRole("button",{name:"Download WebM"}).click();
  const completed=await pending;
  const bytes=await readFile((await completed.path())!);
  return {metadata,filename:completed.suggestedFilename(),bytes,output};
}

test("compresses a real video locally; actual WebM is smaller with audible audio",async({page,baseURL})=>{
  await page.goto("/tools/video-compress");
  await page.locator("html[data-large]").waitFor();
  const input=await source(page,true);
  const outside:string[]=[];
  const origin=new URL(baseURL!).origin;
  page.on("request",request=>{if(!request.url().startsWith(origin+"/")&&!request.url().startsWith("blob:")||request.method()!=="GET")outside.push(request.url());});
  await page.getByLabel("Open local file").setInputFiles(input);
  await page.getByLabel("Resolution",{exact:true}).selectOption("216");
  await page.getByLabel("Size control",{exact:true}).selectOption("target");
  await page.getByLabel("Target size (MB, estimated)",{exact:true}).fill("0.2");
  await page.getByRole("button",{name:"Compress video",exact:true}).click();
  const {metadata,filename,bytes,output}=await download(page);
  expect(metadata).toMatchObject({width:384,height:216});
  expect(filename).toBe("source-audio-compressed.webm");
  expect(bytes.length).toBeLessThan(input.buffer.length);
  expect(await readVideoWebmTracks(new Blob([new Uint8Array(bytes)]))).toEqual({video:1,audio:1});
  await expect(page.getByText(/smaller than the source/)).toBeVisible();
  const peak=await output.evaluate(async(video:HTMLVideoElement)=>{
    const data=await (await fetch(video.currentSrc)).arrayBuffer();
    const ctx=new OfflineAudioContext(1,48_000,48_000),decoded=await ctx.decodeAudioData(data);
    let max=0;for(const sample of decoded.getChannelData(0))max=Math.max(max,Math.abs(sample));
    return max;
  });
  expect(peak).toBeGreaterThan(.03);
  expect(outside).toEqual([]);
});

test("resize fails closed if audio cannot be retained; mute removes audio intentionally",async({page})=>{
  await page.goto("/tools/video-resize");
  await page.locator("html[data-large]").waitFor();
  const silent=await source(page,false);
  const tone=await source(page,true);
  await page.getByLabel("Open local file").setInputFiles(silent);
  await page.getByLabel("Resolution",{exact:true}).selectOption("216");
  await page.getByRole("button",{name:"Resize video",exact:true}).click();
  await expect(page.getByRole("alert").filter({hasText:"One readable audio track could not be verified."})).toBeVisible();
  await expect(page.getByRole("button",{name:"Download WebM"})).toHaveCount(0);
  await page.getByLabel("Audio",{exact:true}).selectOption("mute");
  await page.getByRole("button",{name:"Resize video",exact:true}).click();
  const resized=await download(page);
  expect(resized.filename).toBe("source-silent-resized.webm");
  expect(resized.metadata).toMatchObject({width:384,height:216});
  expect(await readVideoWebmTracks(new Blob([new Uint8Array(resized.bytes)]))).toEqual({video:1,audio:0});
  await page.goto("/tools/video-mute");
  await page.locator("html[data-large]").waitFor();
  await page.getByLabel("Open local file").setInputFiles(tone);
  await page.getByRole("button",{name:"Mute video",exact:true}).click();
  const muted=await download(page);
  expect(muted.filename).toBe("source-audio-muted.webm");
  expect(muted.metadata).toMatchObject({width:640,height:360});
  expect(await readVideoWebmTracks(new Blob([new Uint8Array(muted.bytes)]))).toEqual({video:1,audio:0});
});
