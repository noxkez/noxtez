"use client";

import {useEffect,useRef,useState} from "react";
import {Download,FileAudio} from "lucide-react";
import {save,type EditorProps} from "./common";
import {exportWav} from "./media";

const maxBytes=25_000_000;
const maxSeconds=60;
const sampleRate=48_000;
const unsupportedAudio="No usable audio was decoded. This video may have no audio track, or your browser may not support its audio codec. Try a WebM with Opus or an MP4 with AAC.";

function inspectVideo(file:File,signal:AbortSignal):Promise<void>{
 return new Promise((resolve,reject)=>{
  const video=document.createElement("video");
  const url=URL.createObjectURL(file);
  let ended=false;
  const timer=window.setTimeout(()=>finish(new Error("Video metadata could not be read in time. Try another short video.")),10_000);
  function abort(){finish(new DOMException("File selection changed","AbortError"));}
  function finish(issue?:Error){
   if(ended)return;
   ended=true;
   window.clearTimeout(timer);
   signal.removeEventListener("abort",abort);
   video.onloadedmetadata=null;
   video.onerror=null;
   video.removeAttribute("src");
   video.load();
   URL.revokeObjectURL(url);
   if(issue)reject(issue);else resolve();
  }
  video.preload="metadata";
  video.onloadedmetadata=()=>{
   if(video.videoWidth<1||video.videoHeight<1)finish(new Error("Choose a file with a supported video track, not an audio-only recording."));
   else if(!Number.isFinite(video.duration)||video.duration<=0)finish(new Error("This video has no readable finite duration. Export a finalized short video and try again."));
   else if(video.duration>maxSeconds)finish(new Error("Choose a video that is 60 seconds or shorter."));
   else finish();
  };
  video.onerror=()=>finish(new Error("This video container or video codec could not be read by your browser."));
  signal.addEventListener("abort",abort,{once:true});
  if(signal.aborted){abort();return;}
  video.src=url;
 });
}

type Output={file:File;blob:Blob;duration:number;channels:number};

export default function VideoAudio({files}:EditorProps){
 const file=files[0];
 const running=useRef<AbortController|null>(null);
 const [busy,setBusy]=useState(false);
 const [problem,setProblem]=useState<{file:File;text:string}>();
 const [output,setOutput]=useState<Output>();
 const [preview,setPreview]=useState<{blob:Blob;url:string}>();
 const result=output?.file===file?output:undefined;

 useEffect(()=>{
  setOutput(undefined);
  setProblem(undefined);
  return ()=>running.current?.abort();
 },[file]);
 useEffect(()=>{
  if(!result){setPreview(undefined);return;}
  const url=URL.createObjectURL(result.blob);
  setPreview({blob:result.blob,url});
  return ()=>URL.revokeObjectURL(url);
 },[result]);

 async function extract(){
  if(!file||running.current)return;
  const work=new AbortController();
  running.current=work;
  setBusy(true);
  setProblem(undefined);
  setOutput(undefined);
  try{
   if(file.size<1||file.size>maxBytes)throw new Error("Choose a nonempty video up to 25 MB.");
   await inspectVideo(file,work.signal);
   if(!window.OfflineAudioContext)throw new Error("This browser does not support local audio decoding.");
   let audio:AudioBuffer;
   try{
    const bytes=await file.arrayBuffer();
    if(work.signal.aborted)return;
    const decoder=new OfflineAudioContext(1,1,sampleRate);
    audio=await decoder.decodeAudioData(bytes);
   }catch{throw new Error(unsupportedAudio);}
   if(work.signal.aborted)return;
   if(audio.length<1||!Number.isFinite(audio.duration)||audio.duration<=0)throw new Error(unsupportedAudio);
   if(audio.duration>maxSeconds+0.25)throw new Error("The audio track is longer than the supported 60-second limit.");
   if(audio.numberOfChannels!==1&&audio.numberOfChannels!==2)throw new Error("Only mono and stereo audio tracks are supported.");
   const blob=exportWav(audio,"video-extract-audio",0,audio.duration);
   setOutput({file,blob,duration:audio.duration,channels:audio.numberOfChannels});
  }catch(error){
   if(!work.signal.aborted)setProblem({file,text:error instanceof Error?error.message:"Audio could not be extracted from this video."});
  }finally{
   if(running.current===work){running.current=null;setBusy(false);}
  }
 }

 return <section className="visual-output" aria-label="Extract audio from video">
  <p>Extract a supported mono or stereo audio track as a 48 kHz, 16-bit PCM WAV. Use a video up to 60 seconds and 25 MB. Codec support varies by browser; the video is processed on this device.</p>
  <div className="processor-actions"><button type="button" className="button button-primary" disabled={!file||busy} onClick={()=>void extract()}><FileAudio size={16} aria-hidden="true"/>{busy?"Extracting audio…":"Extract audio"}</button></div>
  {busy&&<p role="status">Reading and decoding audio…</p>}
  {problem?.file===file&&problem&&<p role="alert">{problem.text}</p>}
  {result&&file&&<>
   <p role="status">{result.duration.toFixed(2)} seconds · {result.channels===1?"Mono":"Stereo"} · 48 kHz PCM</p>
   {preview?.blob===result.blob&&<audio src={preview.url} controls aria-label="Extracted audio"/>}
   <div className="processor-actions"><button type="button" className="button button-outline" onClick={()=>save((file.name.replace(/\.[^.]+$/,"")||"video")+"-audio.wav",result.blob)}><Download size={16} aria-hidden="true"/>Download WAV</button></div>
  </>}
 </section>;
}
