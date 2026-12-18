const VIDEO_TYPES = ["video/webm;codecs=vp8,opus","video/webm;codecs=vp9,opus","video/webm"];
export const MAX_CLIP_SECONDS = 30;
export const MIN_CLIP_SECONDS = 0.5;
const MAX_SOURCE_SECONDS = 15*60;
const MAX_SOURCE_PIXELS = 1920*1080;
const MAX_RECORDING_BYTES = 32_000_000;
type CaptureVideo = HTMLVideoElement & {captureStream?:()=>MediaStream};

function webmType() {
  return typeof MediaRecorder === "undefined" ? undefined : VIDEO_TYPES.find(type=>MediaRecorder.isTypeSupported(type));
}
export function canMakeVideoClip() {
  return typeof HTMLVideoElement !== "undefined" && typeof (HTMLVideoElement.prototype as CaptureVideo).captureStream === "function" && !!webmType();
}
export function validateClip(start:number,end:number,duration:number) {
  if (!Number.isFinite(duration) || duration <= 0 || duration > MAX_SOURCE_SECONDS) throw new Error("Use a seekable video with a known duration of up to 15 minutes.");
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || end > duration) throw new Error("Enter a start and end within the source video.");
  const length = end-start;
  if (length + 0.00001 < MIN_CLIP_SECONDS || length - 0.00001 > MAX_CLIP_SECONDS) throw new Error("Choose a clip between 0.5 and 30 seconds.");
  return length;
}
function abortError() { return new DOMException("Clip creation cancelled.","AbortError"); }
function seek(video:HTMLVideoElement,start:number,signal:AbortSignal) {
  signal.throwIfAborted();
  if (!video.seeking && Math.abs(start-video.currentTime)<0.00001 && video.readyState>=2) return Promise.resolve();
  return new Promise<void>((resolve,reject)=>{
    const t=window.setTimeout(()=>finish(new Error("The browser could not seek to that time.")),7000);
    const moved=()=>{ if (!video.seeking && video.readyState>=2) finish(); };
    const failed=()=>finish(new Error("The video could not be decoded at that time."));
    const abort=()=>finish(abortError());
    function finish(error?:Error) {
      clearTimeout(t);video.removeEventListener("seeked",moved);video.removeEventListener("loadeddata",moved);
      video.removeEventListener("error",failed);signal.removeEventListener("abort",abort);
      if (error) reject(error);else resolve();
    }
    video.addEventListener("seeked",moved);video.addEventListener("loadeddata",moved);
    video.addEventListener("error",failed);signal.addEventListener("abort",abort,{once:true});
    try {video.currentTime=start;}catch {failed();}
  });
}

type WebmElement = {id:number; data:number; size:number|null; sizeAt:number};
function readElement(bytes:Uint8Array,pos:number):WebmElement|undefined {
  const vint=(index:number)=>{
    if (index >= bytes.length || !bytes[index]) return;
    let width=1,marker=128;
    while ((bytes[index]&marker)===0) {width++;marker>>=1;}
    if (index+width>bytes.length) return;
    let value=bytes[index]&(marker-1),raw=bytes[index],unknown=value===marker-1;
    for(let i=1;i<width;i++){value=value*256+bytes[index+i];raw=raw*256+bytes[index+i];unknown&&=bytes[index+i]===255;}
    return {value,raw,width,unknown};
  };
  const id=vint(pos);
  if(!id||id.width>4)return;
  const sizeAt=pos+id.width, size=vint(sizeAt);
  if(!size||(!size.unknown&&!Number.isSafeInteger(size.value)))return;
  return {id:id.raw,data:sizeAt+size.width,size:size.unknown?null:size.value,sizeAt};
}
function webmSize(value:number) {
  let width=1;
  while (value >= 2 ** (7*width)-1)width++;
  const bytes=new Uint8Array(width);
  for(let i=width-1;i>=0;i--) {bytes[i]=value%256;value=Math.floor(value/256);}
  bytes[0]|=128>>(width-1);
  return bytes;
}
// Streaming Chromium recorder output often has no Duration. Add it to an unindexed
// WebM only; leave files with their own index untouched instead of moving seek offsets.
export async function withWebmDuration(blob:Blob,milliseconds:number) {
  const header=new Uint8Array(await blob.slice(0,65_536).arrayBuffer());
  const ebml=readElement(header,0);
  if(ebml?.id!==0x1a45dfa3||ebml.size===null)throw new Error("The browser did not produce valid WebM data.");
  const segment=readElement(header,ebml.data+ebml.size);
  if(segment?.id!==0x18538067)throw new Error("The browser returned an invalid WebM segment.");
  if(segment.size!==null || !Number.isFinite(milliseconds) || milliseconds<=0)return blob;
  let info:WebmElement|undefined;
  for(let at=segment.data;at<header.length;){
    const child=readElement(header,at);
    if(!child) return blob;
    if(child.id===0x114d9b74||child.id===0x1c53bb6b)return blob;
    if(child.id===0x1f43b675)break;
    if(child.size===null)return blob;
    if(child.id===0x1549a966)info=child;
    at=child.data+child.size;
  }
  if(!info||info.size===null||info.data+info.size>header.length)return blob;
  const end=info.data+info.size;
  let scale=1_000_000;
  for(let at=info.data;at<end;){
    const field=readElement(header,at);
    if(!field||field.size===null||field.data+field.size>end)return blob;
    if(field.id===0x4489)return blob;
    if(field.id===0x2ad7b1){
      if(field.size<1||field.size>6)return blob;
      scale=0;for(let i=field.data;i<field.data+field.size;i++)scale=scale*256+header[i];
      if(scale<=0)return blob;
    }
    at=field.data+field.size;
  }
  const field=new Uint8Array(11);
  field.set([0x44,0x89,0x88]);
  new DataView(field.buffer).setFloat64(3,milliseconds*1_000_000/scale);
  return new Blob([blob.slice(0,info.sizeAt),webmSize(info.size+field.length),blob.slice(info.data,end),field,blob.slice(end)],{type:"video/webm"});
}

export async function makeVideoClip(video:HTMLVideoElement,start:number,end:number,includeAudio:boolean,signal:AbortSignal,onProgress:(n:number)=>void) {
  const mimeType=webmType(),capture=(video as CaptureVideo).captureStream;
  if(!mimeType||!capture)throw new Error("This browser does not support local WebM clipping. Try a recent desktop Chrome or Edge.");
  const length=validateClip(start,end,video.duration);
  if (!video.videoWidth||!video.videoHeight||video.videoWidth*video.videoHeight>MAX_SOURCE_PIXELS||Math.max(video.videoWidth,video.videoHeight)>1920) throw new Error("Use a playable video up to 1920 × 1080 (or 1080 × 1920).");
  if (document.hidden)throw new Error("Keep this tab open and visible while clipping.");
  const wasMuted=video.muted;
  video.pause();video.muted=true;video.playbackRate=1;
  let captured:MediaStream|undefined;
  try {
    await seek(video,start,signal);
    signal.throwIfAborted();
    captured=capture.call(video);
    const [videoTrack]=captured.getVideoTracks();
    const audioTracks=includeAudio?captured.getAudioTracks():[];
    if(!videoTrack)throw new Error("The browser could not capture a video track.");
    const recording=new MediaRecorder(new MediaStream([videoTrack,...audioTracks]),{mimeType,videoBitsPerSecond:3_000_000,audioBitsPerSecond:128_000});
    const chunks:Blob[]=[];
    let bytes=0,recorded=0;
    const data=await new Promise<Blob>((resolve,reject)=>{
      let finished=false;
      const started=performance.now();
      const timer=window.setInterval(check,20);
      function cleanup(){
        finished=true;clearInterval(timer);
        signal.removeEventListener("abort",abort);
        document.removeEventListener("visibilitychange",hidden);
        video.removeEventListener("ended",ended);
        video.removeEventListener("error",failed);
      }
      function stop(){
        video.pause();
        if(recording.state!=="inactive")recording.stop();
      }
      function fail(error:Error) {
        if(finished)return;cleanup();stop();reject(error);
      }
      function done(){
        if(recorded)return;
        recorded=Math.max(.01,video.currentTime-start);
        onProgress(1);
        stop();
      }
      function check(){
        if(finished||recorded)return;
        const current=video.currentTime-start;
        if(current>=length){done();return;}
        if(performance.now()-started>(length+12)*1000){fail(new Error("The clip stalled. Try a smaller file or a shorter interval."));return;}
        onProgress(Math.max(0,Math.min(.99,current/length)));
      }
      function abort(){fail(abortError());}
      function hidden(){if(document.hidden)fail(new Error("Clipping stopped because the tab was hidden. Try again with this tab visible."));}
      function ended(){if(video.currentTime+0.08<end)fail(new Error("The video stopped playing before the selected end time."));else done();}
      function failed(){fail(new Error("The video stopped decoding while clipping."));}
      recording.ondataavailable=event=>{
        if(finished||!event.data.size)return;
        bytes+=event.data.size;
        if(bytes>MAX_RECORDING_BYTES){fail(new Error("The recorded clip exceeded 32 MB. Use a shorter range."));return;}
        chunks.push(event.data);
      };
      recording.onerror=()=>fail(new Error("The browser couldn't encode this clip as WebM."));
      recording.onstop=()=>{
        if(finished)return;
        cleanup();
        const blob=new Blob(chunks,{type:"video/webm"});
        if(!recorded||!blob.size){reject(new Error("The browser did not finish recording that clip. Try again with a longer section."));return;}
        resolve(blob);
      };
      signal.addEventListener("abort",abort,{once:true});
      document.addEventListener("visibilitychange",hidden);
      video.addEventListener("ended",ended);
      video.addEventListener("error",failed);
      try { recording.start(300); void video.play().catch(()=>fail(new Error("The browser would not play this video for clipping."))); }
      catch { fail(new Error("The browser couldn't start recording this clip.")); }
    });
    signal.throwIfAborted();
    const blob=await withWebmDuration(data,recorded*1000);
    signal.throwIfAborted();
    return {blob,seconds:recorded,hasAudio:audioTracks.length>0};
  } finally {
    captured?.getTracks().forEach(track=>track.stop());
    video.pause();
    video.muted=wasMuted;
  }
}
