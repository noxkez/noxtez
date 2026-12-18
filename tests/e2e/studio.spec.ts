import {test,expect,type Page} from "@playwright/test";
import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import {unzipSync} from "fflate";
import { studioTools } from "../../src/lib/directory/studio";
test.describe.configure({timeout:180000});
const group=(key:string)=>studioTools.filter(t=>t.studio===key);
async function open(page:Page,id:string){
 await page.goto("/tools/"+id);
 const studio=page.locator(".visual-studio");await expect(studio).toBeVisible();return studio;
}
async function download(page:Page,name:string){
 const saved=page.waitForEvent("download",{timeout:14000});
 await page.locator(".visual-studio").getByRole("button",{name,exact:true}).click();
 return readFile(await (await saved).path());
}
async function imageFile(page:Page){
 const png=await page.evaluate(()=>{
  const c=document.createElement("canvas");c.width=300;c.height=160;
  const ctx=c.getContext("2d")!;ctx.fillStyle="#ff5522";ctx.fillRect(0,0,300,160);ctx.fillStyle="#19f";ctx.fillRect(0,0,55,160);
  return c.toDataURL().split(",")[1];
 });
 return {name:"sample.png",mimeType:"image/png",buffer:Buffer.from(png,"base64")};
}
test("home quick actions, themes, file privacy and clipboard detection",async({page})=>{
 await page.setViewportSize({width:1366,height:830});
 await page.goto("/");
 await expect(page.getByRole("heading",{name:"Quick actions"})).toBeVisible();
 await page.getByRole("button",{name:"Pause animation"}).click();
 await expect(page.locator(".drop-scene")).toHaveClass(/paused/);
 await page.getByRole("button",{name:"Design",exact:true}).click();
 await expect(page.locator(".quick-grid a")).toHaveCount(12);
 await page.evaluate(()=>{const data=new DataTransfer();data.setData("text/plain","#16aaee");window.dispatchEvent(new ClipboardEvent("paste",{clipboardData:data}));});
 await expect(page).toHaveURL(/hex-color-picker$/);
 await expect(page.getByLabel("HEX",{exact:true})).toHaveValue("#16aaee");
 await page.goto("/settings");
 await page.getByRole("button",{name:"Jet black"}).click();
 await page.getByRole("switch",{name:"Remember recent files"}).click();
 await page.getByRole("switch",{name:"Keep file copies"}).click();
 await page.goto("/");
 await expect(page.locator("body")).toHaveCSS("background-color","rgb(0, 0, 0)");
 await page.screenshot({path:"test-results/black-home.png"});
 const studio=await open(page,"image-colors");
 await studio.getByLabel("Open local file").setInputFiles(await imageFile(page));
 await expect(studio.getByText("300 × 160 px")).toBeVisible();
 await page.goto("/recent");
 await page.getByRole("button",{name:"Reopen"}).click();
 await expect(page.getByText("300 × 160 px")).toBeVisible();
 await page.goto("/settings");await page.getByRole("switch",{name:"Remember recent files"}).click();
 await expect(page.getByRole("button",{name:"Clear files"})).toBeDisabled();
 await page.goto("/recent");await expect(page.getByText("sample.png")).toHaveCount(0);
});
test("visual color workflows expose editable controls and live previews",async({page})=>{
 for(const {id} of group("colors")){
  const s=await open(page,id);
  await expect(s.getByLabel("HEX",{exact:true})).toBeVisible();
  await s.getByLabel("HEX",{exact:true}).fill("#008855");
  await expect(s.locator('input[type="color"]').first()).toHaveValue("#008855");
  if(id==="hex-color-picker"){
   await s.locator(".color-plane").click({position:{x:50,y:35}});
   await expect(s.getByLabel("HEX",{exact:true})).not.toHaveValue("#008855");
   await page.screenshot({path:"test-results/hex.png"});
  }else if(id==="palette-studio")await expect(s.locator(".palette-bars>div")).toHaveCount(5);
  else await expect(s.locator(".design-preview")).toBeVisible();
 }
});
test("all photo tools preview real pixels and export valid images",async({page})=>{
 const file=await imageFile(page);
 for(const {id} of group("photo")){
  const s=await open(page,id);
  await s.getByLabel("Open local file").setInputFiles(file);
  await expect(s.getByText(/×.*px/)).toBeVisible();
  if(id==="image-colors"){
    await s.locator("canvas").click();await expect(s.locator('input[type=color]')).toHaveValue("#ff5522");
  }else{
    const image=await download(page,"Download PNG");
    expect(image.toString("ascii",1,4),id).toBe("PNG");
    if(id==="round-image")expect(image.readUInt32BE(16)).toBe(160);
    if(id==="image-border")expect(image.readUInt32BE(16)).toBeGreaterThan(300);
  }
 }
});
test("PDF studio loads conversion and page workflows and reopens generated outputs",async({page})=>{
 const doc=await PDFDocument.create();const p=doc.addPage([360,440]);p.drawText("Test Suite",{x:50,y:100,size:28});doc.addPage([400,550]);
 const buffer=Buffer.from(await doc.save());
 for(const {id} of group("pdf")){
  const s=await open(page,id);
  await s.getByLabel("Open local file").setInputFiles({name:"a.pdf",buffer,mimeType:"application/pdf"});
  await expect(s.locator("[role=status]")).toHaveCount(0);
  if(id==="pdf-to-text"){
    const txt=await download(page,"Download TXT");expect(txt.toString()).toContain("Test Suite");continue;
  }
  if(id==="pdf-studio"){
    await s.getByRole("button",{name:"Later"}).first().click();
    await s.getByRole("button",{name:"Rotate"}).first().click();
  }else{
    await expect(s.locator(".page-frame canvas")).toHaveAttribute("height","1200");
    if(id==="pdf-reader"){await s.getByText("Next").click();await expect(s.getByText("2 / 2")).toBeVisible();continue;}
    if(id==="pdf-compress"){await s.getByRole("button",{name:"Compress and save"}).click();await expect(s.getByText(/No smaller copy was found without losing features/)).toBeVisible();continue;}
    if(id==="pdf-to-images"){const zip=await download(page,"Download images ZIP");expect(Object.keys(unzipSync(zip))).toHaveLength(2);continue;}
    if(id==="pdf-sign"){
     const box=(await s.locator(".signature-pad").boundingBox())!;
     await page.mouse.move(box.x+20,box.y+25);await page.mouse.down();await page.mouse.move(box.x+90,box.y+45,{steps:6});await page.mouse.up();
    }
    if(id==="pdf-sign"||id==="pdf-editor")await s.locator(".page-frame canvas").click();
  }
  const edited=await PDFDocument.load(await download(page,"Download PDF"));
  expect(edited.getPageCount(),id).toBe(2);
  if(id==="pdf-studio"){expect(edited.getPage(0).getWidth()).toBe(400);expect(edited.getPage(0).getRotation().angle).toBe(90);}
 }
});
test("ZIP round trip, CSV Studio, chart and printable documents",async({page})=>{
 const file={name:"test.txt",buffer:Buffer.from("hello"),mimeType:"text/plain"};
 const s=await open(page,"zip-create");
 await s.getByLabel("Open local file").setInputFiles([file,file]);
 const zip=await download(page,"Download ZIP");expect(Object.keys(unzipSync(zip))).toHaveLength(2);
 await open(page,"zip-extract");await s.getByLabel("Open local file").setInputFiles({name:"files.zip",buffer:zip,mimeType:"application/zip"});
 await expect(s.getByText("Save file",{exact:true})).toHaveCount(2);
 await open(page,"csv-studio");await s.getByLabel("Month row 1").fill("First");
 expect((await download(page,"Download CSV")).toString()).toContain("First");
 await open(page,"chart-studio");await s.getByText("Line",{exact:true}).click();
 expect((await download(page,"Save chart")).toString("ascii",1,4)).toBe("PNG");
 for(const id of ["receipt-maker","quote-maker","csv-pdf","text-to-pdf"]){
  await open(page,id);
  if(id==="text-to-pdf")await s.getByLabel("Document text").fill("Local document");
  else if(id!=="csv-pdf"){
   for(const label of ["Your business","Customer","Item"])await s.getByLabel(label,{exact:true}).fill("Test");
   await s.getByLabel("Rate",{exact:true}).fill("100");
   if(id==="quote-maker")await s.getByLabel("Valid until").fill("2030-02-01");
   if(id==="receipt-maker")await s.getByLabel("Payment method").fill("Cash");
  }
  const result=await PDFDocument.load(await download(page,"Download PDF"));expect(result.getPageCount(),id).toBeGreaterThan(0);
 }
});
test("daily organizers, timers, keypad and calendar export",async({page})=>{
 const s=await open(page,"desk-calculator");
 for(const name of ["2","×","6","="])await s.getByRole("button",{name,exact:true}).click();
 await expect(s.locator("output")).toHaveText("12");
 await open(page,"quick-notes");await s.getByLabel("Your note").fill("My note");await page.reload();await expect(s.getByLabel("Your note")).toHaveValue("My note");
 await open(page,"task-list");await s.getByLabel("New task").fill("Finish");await s.getByText("Add task").click();await s.getByRole("checkbox").check();await expect(s.getByText(/1 \/ 1 completed/)).toBeVisible();
 await open(page,"random-picker");await s.getByLabel("One name per line").fill("Test");await s.getByText("Pick a name").click();await expect(s.getByRole("status")).toHaveText("Test");
 await open(page,"world-clock");await expect(s.locator(".copy-line b").first()).not.toBeEmpty();
 await open(page,"event-builder");await s.getByLabel("Event title").fill("Visit");await s.getByLabel("Start in local time").fill("2030-01-01T10:30");expect((await download(page,"Download event")).toString()).toContain("SUMMARY:Visit");
 for(const id of ["stopwatch","focus-timer"]){await open(page,id);await s.getByText("Start",{exact:true}).click();await s.getByText("Pause",{exact:true}).click();await s.getByText("Reset").click();}
});
test("audio processing and video frame download",async({page})=>{
 const b=Buffer.alloc(44+32000);b.write("RIFF");b.writeUInt32LE(b.length-8,4);b.write("WAVEfmt ",8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(2,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(32000,28);b.writeUInt16LE(4,32);b.writeUInt16LE(16,34);b.write("data",36);b.writeUInt32LE(b.length-44,40);
 for(let pos=44;pos<b.length;pos+=2)b.writeInt16LE(Math.round(2200*Math.sin(pos/12)),pos);
 for(const {id} of group("media")){
  const s=await open(page,id);
  if(id==="video-frame"){
    // Wrap a canvas VP8 keyframe in a deterministic WebM, independent of headless display refresh.
    const webp=Buffer.from(await page.evaluate(()=>{
      const c=document.createElement("canvas");c.width=120;c.height=90;const ctx=c.getContext("2d")!;
      ctx.fillStyle="#e85621";ctx.fillRect(0,0,120,90);ctx.fillStyle="#070042";ctx.fillRect(5,7,25,48);
      return c.toDataURL("image/webp",.85).split(",")[1];
    }),"base64");
    const at=webp.indexOf("VP8 ");expect(at).toBeGreaterThan(0);
    const frame=webp.subarray(at+8,at+8+webp.readUInt32LE(at+4));
    const elem=(key:string,...parts:Buffer[])=>{const data=Buffer.concat(parts);const size=Buffer.alloc(2);size.writeUInt16BE(0x4000|data.length);return Buffer.concat([Buffer.from(key,"hex"),size,data]);};
    const n=(key:string,value:number)=>elem(key,Buffer.from([value]));
    const header=elem("1a45dfa3",n("4286",1),n("42f7",1),n("42f2",4),n("42f3",8),elem("4282",Buffer.from("webm")),n("4287",2),n("4285",2));
    const duration=Buffer.alloc(8);duration.writeDoubleBE(1000);
    const info=elem("1549a966",elem("2ad7b1",Buffer.from("0f4240","hex")),elem("4489",duration),elem("4d80",Buffer.from("test")),elem("5741",Buffer.from("test")));
    const tracks=elem("1654ae6b",elem("ae",n("d7",1),n("73c5",1),n("83",1),elem("86",Buffer.from("V_VP8")),elem("e0",n("b0",120),n("ba",90))));
    const blocks=[0,250,500,750].map(t=>elem("a3",Buffer.from([129,t>>8,t&255,128]),frame));
    const clip=Buffer.concat([header,elem("18538067",info,tracks,elem("1f43b675",n("e7",0),...blocks))]);
    expect(clip.length).toBeGreaterThan(150);
    await s.getByLabel("Open local file").setInputFiles({name:"sample.webm",mimeType:"video/webm",buffer:Buffer.from(clip)});
    await expect.poll(()=>s.locator("video").evaluate(v=>{const p=v as HTMLVideoElement;return p.readyState>=2?"ready":p.error?.message??"opening";})).toBe("ready");
    expect((await download(page,"Save current frame")).toString("ascii",1,4)).toBe("PNG");
  }else{
    await s.getByLabel("Open local file").setInputFiles({name:"test.wav",mimeType:"audio/wav",buffer:b});
    await s.getByText("Prepare preview").click();const wav=await download(page,"Download WAV");
    expect(wav.toString("ascii",0,4)).toBe("RIFF");expect(wav.readUInt16LE(22)).toBe(id==="audio-mono"?1:2);
  }
 }
});
