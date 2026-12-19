"use client";

import {useEffect,useRef,useState} from "react";
import {Download} from "lucide-react";
import {canEncodeVideo,encodeLocalVideo,maxVideoSeconds,planVideo,type VideoQuality,type VideoResolution,type VideoSource} from "@/engine/video-transcode";
import {errorText,save,type EditorProps} from "./common";

const mb=(bytes:number)=>bytes>=1_000_000?(bytes/1_000_000).toFixed(2)+" MB":(bytes/1000).toFixed(1)+" kB";
const levels:{value:VideoResolution;label:string}[]=[
  {value:"original",label:"Original dimensions"},
  {value:1080,label:"Fit within 1080p"},
  {value:720,label:"Fit within 720p"},
  {value:480,label:"Fit within 480p"},
  {value:360,label:"Fit within 360p"},
  {value:216,label:"Fit within 216p"},
];
type Result=Awaited<ReturnType<typeof encodeLocalVideo>>;

export default function VideoCompress({id,files}:EditorProps){
  const resize=id==="video-resize",mute=id==="video-mute";
  const operation=mute?"Mute video":resize?"Resize video":"Compress video";
  const file=files[0];
  const [sourceUrl,setSourceUrl]=useState("");
  const [outputUrl,setOutputUrl]=useState("");
  const [source,setSource]=useState<VideoSource>();
  const [supported,setSupported]=useState<{video:boolean;audio:boolean}>();
  const [resolution,setResolution]=useState<VideoResolution>(mute?"original":720);
  const [method,setMethod]=useState<"quality"|"target">("quality");
  const [quality,setQuality]=useState<VideoQuality>(mute?"compact":"balanced");
  const [target,setTarget]=useState("5");
  const [keepAudio,setKeepAudio]=useState(!mute);
  const [issue,setIssue]=useState("");
  const [progress,setProgress]=useState(0);
  const [busy,setBusy]=useState(false);
  const [result,setResult]=useState<Result>();
  const player=useRef<HTMLVideoElement>(null);
  const encoder=useRef<AbortController|null>(null);
  useEffect(()=>{setSupported({video:canEncodeVideo(false),audio:canEncodeVideo(true)});},[]);
  useEffect(()=>{
    setSource(undefined);setResult(undefined);setIssue("");setProgress(0);setBusy(false);
    if(!file){setSourceUrl("");return;}
    const url=URL.createObjectURL(file);
    setSourceUrl(url);
    return ()=>{const pending=encoder.current;encoder.current=null;pending?.abort();URL.revokeObjectURL(url);};
  },[file]);
  useEffect(()=>{
    if(!result){setOutputUrl("");return;}
    const url=URL.createObjectURL(result.blob);setOutputUrl(url);
    return ()=>URL.revokeObjectURL(url);
  },[result]);

  let preview:ReturnType<typeof planVideo>|undefined,settingIssue="";
  if(source){
    try{preview=planVideo(source,{resolution,quality,keepAudio,targetBytes:!mute&&!resize&&method==="target"?Number(target)*1_000_000:undefined});}
    catch(e){settingIssue=errorText(e);}
  }
  function change(action:()=>void){if(busy)return;action();setResult(undefined);setIssue("");}
  async function start(){
    if(!preview||!player.current||encoder.current)return;
    const control=new AbortController();encoder.current=control;
    setBusy(true);setProgress(0);setResult(undefined);setIssue("");
    try{
      const encoded=await encodeLocalVideo(player.current,preview,control.signal,value=>{
        if(encoder.current===control)setProgress(value);
      });
      if(encoder.current===control)setResult(encoded);
    }catch(e){
      if(encoder.current===control)setIssue(control.signal.aborted?"Encoding cancelled. Nothing was downloaded.":errorText(e));
    }finally{
      if(encoder.current===control){encoder.current=null;setBusy(false);}
    }
  }
  if(!file)return null;
  const measured=result?(1-result.blob.size/file.size)*100:0;
  const filename=(file.name.replace(/\.[^.]+$/,"")||"video")+"-"+(mute?"muted":resize?"resized":"compressed")+".webm";
  return <div className="studio-stack">
    <p>Encode a local WebM without uploading your file. Keep this tab visible; encoding takes about as long as the video. Maximum {maxVideoSeconds} seconds and 1080p input. Output is re-encoded at up to 30 frames per second.</p>
    {sourceUrl&&<video aria-label="Source video" className="visual-media video-preview" ref={player} src={sourceUrl} preload="auto" playsInline controls={!busy}
      onLoadedMetadata={event=>{const v=event.currentTarget;setSource({width:v.videoWidth,height:v.videoHeight,seconds:v.duration});setIssue("");}}
      onError={()=>{setSource(undefined);setIssue("This browser cannot read the video’s codec. Try another browser or a compatible source file.");}}/>}
    {source&&<p className="muted">Source: {source.width} × {source.height} · {Number.isFinite(source.seconds)?source.seconds.toFixed(2)+" s":"unknown duration"} · {mb(file.size)}</p>}
    {supported&&!supported.video&&<p role="alert">This browser does not support local WebM video encoding. Try a recent desktop Chrome or Edge.</p>}
    <fieldset disabled={busy} className="field-grid">
      {!mute&&<label className="field"><span>Resolution</span><select aria-label="Resolution" value={resolution} onChange={event=>{const value=event.currentTarget.value;change(()=>setResolution(value==="original"?value:Number(value) as VideoResolution));}}>
        {levels.map(level=><option key={level.value} value={level.value}>{level.label}</option>)}
      </select></label>}
      {!mute&&!resize&&<label className="field"><span>Size control</span><select aria-label="Size control" value={method} onChange={event=>{const value=event.currentTarget.value as typeof method;change(()=>setMethod(value));}}>
        <option value="quality">Quality preset</option><option value="target">Estimated target size</option>
      </select></label>}
      {!mute&&(resize||method==="quality")&&<label className="field"><span>Quality</span><select aria-label="Quality" value={quality} onChange={event=>{const value=event.currentTarget.value as VideoQuality;change(()=>setQuality(value));}}>
        <option value="compact">Compact</option><option value="balanced">Balanced</option><option value="detail">More detail</option>
      </select></label>}
      {!mute&&!resize&&method==="target"&&<label className="field"><span>Target size (MB, estimated)</span><input type="number" min=".1" max="30" step=".1" inputMode="decimal" aria-label="Target size (MB, estimated)" value={target} onChange={event=>{const value=event.currentTarget.value;change(()=>setTarget(value));}}/></label>}
      {!mute&&<label className="field"><span>Audio</span><select value={keepAudio?"keep":"mute"} aria-label="Audio" onChange={event=>{const value=event.currentTarget.value;change(()=>setKeepAudio(value==="keep"));}}>
        <option value="keep">Keep audio</option><option value="mute">No audio</option>
      </select></label>}
    </fieldset>
    {resize&&<p className="muted">Fits without cropping or upscaling. Dimensions are rounded to even pixels; use a lower resolution for a smaller frame.</p>}
    {mute&&<p className="muted">Audio is intentionally removed. Video is re-encoded; only the frame dimensions are kept where the encoder allows, and the output can be larger.</p>}
    {!mute&&<p className="muted">Keep audio requires one verifiable active audio track. Additional audio tracks, subtitles and original metadata aren’t copied.</p>}
    {keepAudio&&supported?.video&&!supported.audio&&<p role="status">Audio capture is unavailable here. Try another browser, or explicitly choose No audio.</p>}
    {preview&&!resize&&!mute&&<p className="muted">Planned output: {preview.width} × {preview.height} · bitrate-based estimate {mb(preview.estimatedBytes)}. The actual file can be larger or smaller; a target is not a guarantee.</p>}
    {preview&&resize&&<p className="muted">Output dimensions: {preview.width} × {preview.height}</p>}
    {settingIssue&&<p className="form-error" role="status">{settingIssue}</p>}
    {issue&&<p className="form-error" role="alert">{issue}</p>}
    <div className="processor-actions">
      <button type="button" className="button button-primary" onClick={()=>void start()} disabled={!preview||busy||!supported?.video||(keepAudio&&!supported.audio)}>{operation}</button>
      {busy&&<button type="button" className="button button-outline" onClick={()=>encoder.current?.abort()}>Cancel encoding</button>}
    </div>
    {busy&&<div role="status">Encoding locally… {Math.floor(progress*100)}% <progress aria-label="Encoding progress" value={progress} max={1}/></div>}
    {result&&<section aria-labelledby="video-encode-result">
      <h2 id="video-encode-result">WebM ready</h2>
      <p>Output: {result.width} × {result.height} · {mb(result.blob.size)} · {result.hasAudio?"Audio track included":"No audio track"}</p>
      <p>{measured>=.05?measured.toFixed(1)+"% smaller than the source.":measured<=-.05?(-measured).toFixed(1)+"% larger than the source.":"Same size as the source (within rounding)."}</p>
      {!resize&&!mute&&measured<=0&&<p>Your original is no larger. Try a lower resolution or a smaller target before replacing it.</p>}
      {outputUrl&&<video className="visual-media video-preview" aria-label="Output video" src={outputUrl} controls playsInline preload="metadata"/>}
      <button type="button" className="button button-outline" onClick={()=>save(filename,result.blob)}><Download size={16}/>Download WebM</button>
    </section>}
  </div>;
}
