"use client";

import {useEffect,useRef,useState} from "react";
import {Download} from "lucide-react";
import {buildLocalVideoStills,evenlySpacedTimes,MAX_VIDEO_STILLS,readLocalVideoInfo,videoOutputStem,videoTimeLabel,type LocalVideoInfo} from "@/engine/video-inspection";
import {fileSize} from "@/lib/files";
import {errorText,save,type EditorProps} from "./common";

type Output={name:string;blob:Blob};
export default function VideoInspection({files,id}:EditorProps){
  const file=files[0];
  const metadata=id==="video-metadata",sheet=id==="video-contact-sheet";
  const [info,setInfo]=useState<LocalVideoInfo|null>(null);
  const [count,setCount]=useState("12"),[columns,setColumns]=useState("4");
  const [start,setStart]=useState("0"),[end,setEnd]=useState("");
  const [result,setResult]=useState<Output|null>(null),[image,setImage]=useState("");
  const [error,setError]=useState(""),[status,setStatus]=useState("");
  const running=useRef<AbortController|null>(null);

  useEffect(()=>{
    setInfo(null);setError("");setResult(null);setStart("0");setEnd("");
    if(!file)return;
    const controller=new AbortController();
    setStatus("Reading the video on this device…");
    void readLocalVideoInfo(file,controller.signal).then(value=>{
      if(controller.signal.aborted)return;
      setInfo(value);setEnd(String(value.duration));setStatus("");
    }).catch(issue=>{
      if(!controller.signal.aborted){setError(errorText(issue));setStatus("");}
    });
    return ()=>{controller.abort();running.current?.abort();running.current=null;};
  },[file]);
  useEffect(()=>{
    if(!result||!sheet){setImage("");return;}
    const url=URL.createObjectURL(result.blob);setImage(url);
    return ()=>URL.revokeObjectURL(url);
  },[result,sheet]);

  async function run(){
    if(!file||!info||running.current)return;
    setError("");setResult(null);
    const config={count:count.trim()?Number(count):NaN,columns:sheet&&columns.trim()?Number(columns):4,
      start:start.trim()?Number(start):NaN,end:end.trim()?Number(end):NaN};
    try{evenlySpacedTimes(info.duration,config);}catch(issue){setError(errorText(issue));return;}
    const controller=new AbortController();running.current=controller;
    setStatus("Decoding video frames on this device…");
    try{
      const output=await buildLocalVideoStills(file,config,sheet?"sheet":"zip",controller.signal,
        (current,total)=>setStatus("Captured "+current+" of "+total+" frames."));
      if(!controller.signal.aborted){setResult(output);setStatus("Ready to download.");}
    }catch(issue){if(!controller.signal.aborted){setError(errorText(issue));setStatus("");}}
    finally{if(running.current===controller)running.current=null;}
  }
  function cancel(){
    running.current?.abort();running.current=null;setStatus("Cancelled.");
  }
  function downloadInfo(){
    if(info)save(videoOutputStem(info.name)+"-metadata.json",new Blob([JSON.stringify(info,null,2)+"\n"],{type:"application/json"}));
  }
  return <div className="stack-form">
    {!file&&<p>Choose one video file supported by this browser.</p>}
    {error&&<p role="alert" className="form-error">{error}</p>}
    {status&&<p role="status">{status}</p>}
    {info&&<>
      {metadata?<><dl className="panel info-panel">
        <div><dt>Duration</dt><dd>{videoTimeLabel(info.duration)}</dd></div>
        <div><dt>Resolution</dt><dd>{info.width} × {info.height}</dd></div>
        <div><dt>File size</dt><dd>{fileSize(info.bytes)} · {info.bytes} bytes</dd></div>
        <div><dt>Source MIME type</dt><dd>{info.mime}</dd></div>
        <div><dt>Estimated overall bitrate</dt><dd>{(info.averageBitsPerSecond/1000).toFixed(1)} kb/s</dd></div>
      </dl><p>Bitrate is estimated from the whole file size and duration. This report does not infer codecs, frame rate, or individual audio tracks.</p>
      <button type="button" className="button button-primary" onClick={downloadInfo}><Download size={16} aria-hidden="true"/>Download metadata JSON</button></>
      :<><p>Capture evenly spaced frames from a time range. Times are sampling positions; the browser selects the nearest decodable frame.</p>
      <div className="field-grid">
        <label className="field"><span>Frames</span><input type="number" min={1} max={MAX_VIDEO_STILLS} value={count} disabled={!!running.current} onChange={e=>{setCount(e.target.value);setResult(null);}}/></label>
        {sheet&&<label className="field"><span>Columns</span><input type="number" min={1} max={6} value={columns} disabled={!!running.current} onChange={e=>{setColumns(e.target.value);setResult(null);}}/></label>}
        <label className="field"><span>Start (seconds)</span><input type="number" min={0} max={info.duration} step="any" value={start} disabled={!!running.current} onChange={e=>{setStart(e.target.value);setResult(null);}}/></label>
        <label className="field"><span>End (seconds)</span><input type="number" min={0} max={info.duration} step="any" value={end} disabled={!!running.current} onChange={e=>{setEnd(e.target.value);setResult(null);}}/></label>
      </div>
      <div className="processor-actions">
        <button type="button" className="button button-primary" disabled={!!running.current} onClick={()=>void run()}>{sheet?"Create contact sheet":"Extract thumbnails"}</button>
        {running.current&&<button type="button" className="button button-outline" onClick={cancel}>Cancel</button>}
        {result&&<button type="button" className="button button-outline" onClick={()=>save(result.name,result.blob)}><Download size={16} aria-hidden="true"/>{sheet?"Download contact sheet PNG":"Download thumbnails ZIP"}</button>}
      </div>
      {image&&<img alt="Video contact sheet with timestamped frames" src={image} style={{maxWidth:"100%",height:"auto"}}/>}
      </>}
    </>}
  </div>;
}
