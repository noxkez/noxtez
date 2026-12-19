import {expect,test} from "@playwright/test";
import {withWebmDuration} from "../../src/engine/video-clip";

test("Home detects video, lists the new tools, and keeps the same file after opening a tool and refreshing",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/");
  await expect(page.getByRole("button",{name:"Choose files",exact:true})).toBeEnabled();
  const raw=await page.evaluate(async()=>{
    const canvas=document.createElement("canvas");canvas.width=160;canvas.height=90;
    const context=canvas.getContext("2d")!;
    let frame=0;
    const draw=()=>{context.fillStyle=frame++%2?"#782cde":"#39c6a8";context.fillRect(0,0,160,90);};
    const stream=canvas.captureStream(15);draw();
    const recorder=new MediaRecorder(stream,{mimeType:"video/webm;codecs=vp8"});
    const chunks:Blob[]=[];
    recorder.ondataavailable=event=>chunks.push(event.data);
    const stopped=new Promise<void>((resolve,reject)=>{recorder.onstop=()=>resolve();recorder.onerror=reject;});
    recorder.start();
    const repaint=setInterval(draw,65);
    try{
      await new Promise(resolve=>setTimeout(resolve,720));
      recorder.stop();await stopped;
      return [...new Uint8Array(await new Blob(chunks).arrayBuffer())];
    }finally{clearInterval(repaint);stream.getTracks().forEach(track=>track.stop());}
  });
  const blob=await withWebmDuration(new Blob([new Uint8Array(raw)],{type:"video/webm"}),720);
  const file={name:"video-directory-fixture.webm",mimeType:"video/webm",buffer:Buffer.from(await blob.arrayBuffer())};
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
