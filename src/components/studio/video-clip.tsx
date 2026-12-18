"use client";

import {useEffect,useRef,useState} from "react";
import {Download,Scissors} from "lucide-react";
import {canMakeVideoClip,makeVideoClip,MAX_CLIP_SECONDS,validateClip} from "@/engine/video-clip";
import {errorText,save,type EditorProps} from "./common";

type Result = Awaited<ReturnType<typeof makeVideoClip>>;
const formatSeconds=(n:number)=>String(Math.floor(n*1000)/1000);

export default function VideoClip({files}:EditorProps){
  const [compatible,setCompatible]=useState<boolean>();
  const [url,show]=useState("");
  const [duration,setDuration]=useState(0);
  const [start,setStart]=useState("0"),[end,setEnd]=useState("");
  const [audio,setAudio]=useState(true);
  const [issue,setIssue]=useState("");
  const [busy,setBusy]=useState(false),[progress,setProgress]=useState(0);
  const [result,setResult]=useState<Result>();
  const [preview,setPreview]=useState("");
  const player=useRef<HTMLVideoElement>(null);
  const active=useRef<AbortController|null>(null);

  useEffect(()=>{setCompatible(canMakeVideoClip());},[]);
  useEffect(()=>{
    const file=files[0];
    if(!file)return;
    const link=URL.createObjectURL(file);show(link);
    return ()=>{active.current?.abort();active.current=null;URL.revokeObjectURL(link);};
  },[files]);
  useEffect(()=>{
    if(!result){setPreview("");return;}
    const link=URL.createObjectURL(result.blob);setPreview(link);
    return ()=>URL.revokeObjectURL(link);
  },[result]);

  function clear(){
    setIssue("");setResult(undefined);
  }
  async function run(){
    if(!player.current||active.current||!compatible)return;
    clear();
    try { validateClip(start.trim()?Number(start):NaN,end.trim()?Number(end):NaN,duration); }
    catch(error){setIssue(errorText(error));return;}
    const controller=new AbortController();
    active.current=controller;setBusy(true);setProgress(0);
    try{
      const clipped=await makeVideoClip(player.current,Number(start),Number(end),audio,controller.signal,setProgress);
      if(active.current===controller)setResult(clipped);
    }catch(error){
      if(active.current===controller)setIssue(controller.signal.aborted?"Clip cancelled.":errorText(error));
    }finally{
      if(active.current===controller){active.current=null;setBusy(false);}
    }
  }
  function mark(which:"start"|"end"){
    const time=player.current?.currentTime;
    if(time===undefined||!Number.isFinite(time))return;
    clear();
    if(which==="start")setStart(formatSeconds(time));
    else setEnd(formatSeconds(time));
  }
  const clipName=(files[0]?.name.replace(/\.[^.]*$/u,"")||"video")+"-clip.webm";

  return <div className="studio-stack">
    <p>Trim a local video into a new WebM clip. The browser re-encodes at playback speed, so cut points are approximate. The original file isn’t changed or uploaded.</p>
    {compatible===false&&<p className="form-error" role="alert">This browser cannot make local WebM clips. Try a recent desktop Chrome or Edge.</p>}
    <video aria-label="Source video" ref={player} controls={!busy} playsInline preload="auto" src={url||undefined}
      onLoadedData={event=>{
        const seconds=event.currentTarget.duration;
        setDuration(seconds);
        if(!Number.isFinite(seconds)||seconds<=0||seconds>900){setIssue("Use a seekable video with a known duration of up to 15 minutes.");return;}
        setIssue("");setStart("0");setEnd(formatSeconds(Math.min(seconds,MAX_CLIP_SECONDS)));
      }}
      onError={()=>setIssue("This browser could not decode the selected video. Try another local MP4 or WebM.")}/>
    {duration>0&&Number.isFinite(duration)&&<p>Source duration: {duration.toFixed(2)} seconds.</p>}
    <form className="studio-stack" onSubmit={event=>{event.preventDefault();void run();}}>
      <div className="visual-row">
        <label className="field grow">Start (seconds)
          <input disabled={busy} min="0" max={duration} step=".001" type="number" inputMode="decimal" value={start} onChange={event=>{clear();setStart(event.target.value);}} required/>
        </label>
        <label className="field grow">End (seconds)
          <input disabled={busy} min="0" max={duration} step=".001" type="number" inputMode="decimal" value={end} onChange={event=>{clear();setEnd(event.target.value);}} required/>
        </label>
      </div>
      <div className="visual-row">
        <button type="button" className="button button-outline" onClick={()=>mark("start")} disabled={busy||!end}>Use playhead as start</button>
        <button type="button" className="button button-outline" onClick={()=>mark("end")} disabled={busy||!end}>Use playhead as end</button>
      </div>
      <label><input type="checkbox" checked={audio} onChange={event=>{clear();setAudio(event.target.checked);}} disabled={busy}/> Include source audio when available</label>
      <p>Clips: 0.5–30 seconds. Source: a browser-playable video up to 15 minutes and 1080p-class resolution. Keep this tab visible while exporting.</p>
      <div className="visual-row">
        <button className="button button-primary" type="submit" disabled={busy||!compatible||!end}><Scissors size={17}/>Make WebM clip</button>
        {busy&&<button className="button button-outline" type="button" onClick={()=>active.current?.abort()}>Cancel clip</button>}
      </div>
    </form>
    {busy&&<div><p role="status">Making clip…</p><progress aria-label="Clip progress" max={1} value={progress}/></div>}
    {issue&&<p className="form-error" role="alert">{issue}</p>}
    {result&&<>
      <h2>Clip ready</h2>
      <p role="status">Approximately {result.seconds.toFixed(2)} seconds · WebM · {result.hasAudio?"audio track included":audio?"no audio track captured":"audio excluded"}.</p>
      <video aria-label="Output clip" controls playsInline preload="metadata" src={preview||undefined}/>
      <button className="button button-outline" type="button" onClick={()=>save(clipName,result.blob)}><Download size={17}/>Download WebM</button>
    </>}
  </div>;
}
