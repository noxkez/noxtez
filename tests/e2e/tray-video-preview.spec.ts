import {resolve} from "node:path";
import {expect,test} from "@playwright/test";

test("Home tray previews a local MP4 frame and releases the video when removed",async({page})=>{
  await page.addInitScript(()=>{
    const revoked:string[]=[];
    const revoke=URL.revokeObjectURL.bind(URL);
    Object.defineProperty(window,"__trayVideoRevoked",{value:revoked});
    URL.revokeObjectURL=url=>{revoked.push(url);revoke(url);};
  });
  await page.setViewportSize({width:390,height:844});
  await page.goto("/");
  await expect(page.getByRole("button",{name:"Choose files",exact:true})).toBeEnabled();
  const picker=page.getByLabel("Choose files",{exact:true});
  // Synthetic H.264 baseline video with a blue frame and no private source.
  await picker.setInputFiles(resolve(process.cwd(),"tests/fixtures/tray-preview/blue.mp4"));
  const preview=page.getByTestId("tray-file-preview");
  const player=preview.getByLabel("Video preview");
  await expect(player).toHaveAttribute("src",/^blob:/);
  await expect.poll(()=>player.evaluate((video:HTMLVideoElement)=>video.readyState)).toBeGreaterThanOrEqual(2);
  const media=await player.evaluate((video:HTMLVideoElement)=>{
    const canvas=document.createElement("canvas");
    const ctx=canvas.getContext("2d")!;
    ctx.drawImage(video,0,0);
    return {width:video.videoWidth,controls:video.controls,playsInline:video.playsInline,paused:video.paused,autoplay:video.autoplay,color:Array.from(ctx.getImageData(5,5,1,1).data)};
  });
  expect(media).toMatchObject({width:32,controls:true,playsInline:true,paused:true,autoplay:false});
  expect(media.color[2]).toBeGreaterThan(150);
  for(const width of [390,1280]){
    await page.setViewportSize({width,height:844});
    const bounds=await player.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.width).toBeGreaterThan(90);
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(width+1);
  }
  const source=await player.getAttribute("src");
  await page.getByRole("button",{name:"Remove blue.mp4",exact:true}).click();
  await expect(preview).toHaveCount(0);
  await expect.poll(()=>page.evaluate(url=>(window as unknown as {__trayVideoRevoked:string[]}).__trayVideoRevoked.includes(url!),source)).toBe(true);

  await picker.setInputFiles({name:"unreadable.mp4",mimeType:"video/mp4",buffer:Buffer.from("\0\0\0\x18ftypisom\0\0\0\0isom")});
  await expect(preview.getByRole("status")).toContainText("Video preview isn’t available");
  await expect(preview.locator("video")).toHaveCount(0);
  await expect(page.getByRole("group",{name:"Tools for unreadable.mp4"})).toBeVisible();
});

test("Home tray offers native audio controls without autoplay",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/");
  await expect(page.getByRole("button",{name:"Choose files",exact:true})).toBeEnabled();
  const count=4_000;
  const wav=Buffer.alloc(44+count*2);
  wav.write("RIFF",0);wav.writeUInt32LE(wav.length-8,4);wav.write("WAVEfmt ",8);
  wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);
  wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);
  wav.write("data",36);wav.writeUInt32LE(count*2,40);
  for(let i=0;i<count;i++)wav.writeInt16LE(Math.round(4096*Math.sin(2*Math.PI*440*i/8000)),44+i*2);
  await page.getByLabel("Choose files",{exact:true}).setInputFiles({name:"tone.wav",mimeType:"audio/wav",buffer:wav});
  const audio=page.getByTestId("tray-file-preview").getByLabel("Audio preview");
  await expect(audio).toHaveAttribute("src",/^blob:/);
  await expect.poll(()=>audio.evaluate((element:HTMLAudioElement)=>element.duration)).toBe(0.5);
  expect(await audio.evaluate((element:HTMLAudioElement)=>({controls:element.controls,paused:element.paused,autoplay:element.autoplay}))).toEqual({controls:true,paused:true,autoplay:false});
});
