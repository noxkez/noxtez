export type LocalVideoInfo={name:string;mime:string;bytes:number;duration:number;width:number;height:number;averageBitsPerSecond:number};
export type VideoFramePlan={count:number;start:number;end:number;columns:number};
export const MAX_VIDEO_STILLS=24;

export function evenlySpacedTimes(duration:number,{count,start,end,columns}:VideoFramePlan) {
  if(!Number.isFinite(duration)||duration<=0||!Number.isInteger(count)||count<1||count>MAX_VIDEO_STILLS||
    !Number.isFinite(start)||!Number.isFinite(end)||start<0||end>duration||start>=end||
    !Number.isInteger(columns)||columns<1||columns>6) throw new Error("Choose a valid time range, 1–24 frames and 1–6 columns.");
  return Array.from({length:count},(_,i)=>start+(i+.5)*(end-start)/count);
}
export function fitVideoFrame(width:number,height:number,maxWidth:number,maxHeight:number){
  const scale=Math.min(1,maxWidth/width,maxHeight/height);
  return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}
export function videoSheetLayout(width:number,height:number,count:number,requestedColumns:number){
  const columns=Math.min(requestedColumns,count),rows=Math.ceil(count/columns);
  const pad=8,labelArea=29;
  // Some mobile browsers reject canvases taller than 4096px. Shrink the
  // image cells, not the timestamp text, for a long single-column sheet.
  const tile=fitVideoFrame(width,height,320,Math.min(240,Math.floor((4096-pad)/rows)-pad-labelArea));
  const frameWidth=Math.max(154,tile.width),cellHeight=tile.height+labelArea;
  return {columns,tile,frameWidth,cellHeight,pad,width:columns*(frameWidth+pad)+pad,height:rows*(cellHeight+pad)+pad};
}
export function videoTimeLabel(seconds:number){
  const ms=Math.max(0,Math.round(seconds*1000));
  return [Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60]
    .map(value=>String(value).padStart(2,"0")).join(":")+"."+String(ms%1000).padStart(3,"0");
}
export function videoOutputStem(name:string){
  return name.replace(/\.[^.]+$/u,"").replace(/[^a-z0-9_-]+/gi,"-").replace(/^-+|-+$/g,"").slice(0,70)||"video";
}

function videoEvent(video:HTMLVideoElement,event:string,signal:AbortSignal){
  return new Promise<void>((resolve,reject)=>{
    let timer:number;
    const finish=(error?:Error)=>{
      window.clearTimeout(timer);video.removeEventListener(event,success);video.removeEventListener("error",failure);signal.removeEventListener("abort",abort);
      if(error)reject(error);else resolve();
    };
    const success=()=>finish(), failure=()=>finish(new Error("This browser could not decode the selected video."));
    const abort=()=>finish(new DOMException("Cancelled","AbortError"));
    if(signal.aborted)return abort();
    if(video.error)return failure();
    timer=window.setTimeout(()=>finish(new Error("The browser took too long to decode this video.")),10000);
    video.addEventListener(event,success);video.addEventListener("error",failure);signal.addEventListener("abort",abort,{once:true});
  });
}
async function withLocalVideo<T>(file:File,signal:AbortSignal,use:(video:HTMLVideoElement,info:LocalVideoInfo)=>Promise<T>){
  const video=document.createElement("video");
  const url=URL.createObjectURL(file);
  video.preload="auto";video.muted=true;video.playsInline=true;
  try{
    const ready=videoEvent(video,"loadedmetadata",signal);
    video.src=url;
    await ready;
    const {duration,videoWidth:width,videoHeight:height}=video;
    if(!Number.isFinite(duration)||duration<=0||!width||!height) throw new Error("This video does not report a finite duration and resolution in this browser.");
    return await use(video,{name:file.name,mime:file.type||"Not reported",bytes:file.size,duration,width,height,
      averageBitsPerSecond:Math.round(file.size*8/duration)});
  } finally {
    video.pause();video.removeAttribute("src");video.load();URL.revokeObjectURL(url);
  }
}
export const readLocalVideoInfo=(file:File,signal:AbortSignal)=>withLocalVideo(file,signal,async(_video,info)=>info);

async function seekVideo(video:HTMLVideoElement,time:number,signal:AbortSignal){
  signal.throwIfAborted();
  if(Math.abs(video.currentTime-time)>0.0001){
    const seeking=videoEvent(video,"seeked",signal);
    video.currentTime=time;
    await seeking;
  }
  if(video.readyState<2)await videoEvent(video,"loadeddata",signal);
  signal.throwIfAborted();
}
function makeCanvas(width:number,height:number){
  const canvas=document.createElement("canvas");
  canvas.width=width;canvas.height=height;
  const context=canvas.getContext("2d",{alpha:false});
  if(!context)throw new Error("Could not open video export canvas.");
  return {canvas,context};
}
const png=(canvas:HTMLCanvasElement)=>new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("Could not export this frame.")),"image/png"));
export async function buildLocalVideoStills(file:File,plan:VideoFramePlan,output:"sheet"|"zip",signal:AbortSignal,progress:(current:number,total:number)=>void){
  return withLocalVideo(file,signal,async(video,info)=>{
    if(Math.max(info.width,info.height)>4096||info.width*info.height>9_000_000)throw new Error("Use a video up to 4K (9 megapixels per frame) for frame exports.");
    const times=evenlySpacedTimes(info.duration,plan);
    const stem=videoOutputStem(file.name);
    if(output==="sheet"){
      const {columns,tile,frameWidth,pad,cellHeight,width,height}=videoSheetLayout(info.width,info.height,times.length,plan.columns);
      const {canvas,context}=makeCanvas(width,height);
      context.fillStyle="#161a20";context.fillRect(0,0,canvas.width,canvas.height);
      context.font="13px monospace";context.textBaseline="alphabetic";
      for(let i=0;i<times.length;i++){
        await seekVideo(video,times[i],signal);
        const x=pad+i%columns*(frameWidth+pad), y=pad+Math.floor(i/columns)*(cellHeight+pad);
        context.fillStyle="#242a34";context.fillRect(x,y,frameWidth,cellHeight);
        context.drawImage(video,x+Math.floor((frameWidth-tile.width)/2),y,tile.width,tile.height);
        context.fillStyle="#fff";context.fillText(videoTimeLabel(times[i]),x+7,y+tile.height+19);
        progress(i+1,times.length);
      }
      const blob=await png(canvas);signal.throwIfAborted();
      return {name:stem+"-contact-sheet.png",blob};
    }
    const tile=fitVideoFrame(info.width,info.height,320,240);
    const {canvas,context}=makeCanvas(tile.width,tile.height);
    const entries:Record<string,Uint8Array>={};
    let bytes=0;
    for(let i=0;i<times.length;i++){
      await seekVideo(video,times[i],signal);
      context.drawImage(video,0,0,tile.width,tile.height);
      const frame=new Uint8Array(await (await png(canvas)).arrayBuffer());
      signal.throwIfAborted();
      bytes+=frame.byteLength;
      if(bytes>24_000_000)throw new Error("The thumbnails are too large to package. Try fewer frames.");
      entries["frame-"+String(i+1).padStart(2,"0")+"-"+videoTimeLabel(times[i]).replace(/:/g,"-")+".png"]=frame;
      progress(i+1,times.length);
    }
    const {zipSync}=await import("fflate");signal.throwIfAborted();
    return {name:stem+"-thumbnails.zip",blob:new Blob([new Uint8Array(zipSync(entries,{level:0})).buffer],{type:"application/zip"})};
  });
}
