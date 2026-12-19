"use client";

import {Archive,Code2,File,FileText,Film,Image as ImageIcon,Music2,Table2} from "lucide-react";
import {useEffect,useState} from "react";
import type {FileInspection} from "@/lib/files";
import {canDecodeTrayThumbnail,trayRasterMime} from "@/lib/tray-preview";
import styles from "./tray-file-preview.module.css";
import {DocumentFilePreview} from "./document-file-preview";

export {trayFileDetails} from "@/lib/tray-preview";

const previewDocuments=new Set(["PDF","CSV","JSON","TEXT","HTML"]);
const mediaTypes:Readonly<Record<string,string>>={
  "MP4 video":"video/mp4",
  "WebM video":"video/webm",
  "Ogg video":"video/ogg",
  "WAV audio":"audio/wav",
  "MP4 audio":"audio/mp4",
  "WebM audio":"audio/webm",
  "Ogg audio":"audio/ogg",
};

function LocalMediaPreview({file,label,video}:{file:File;label:string;video:boolean}){
  const kind=video?"Video":"Audio";
  const [source,setSource]=useState<{file:File;label:string;url:string}>();
  const [failed,setFailed]=useState<{file:File;label:string;url?:string}>();
  useEffect(()=>{
    let active=true;
    let url:string|undefined;
    void (async()=>{
      let type=mediaTypes[label];
      if(label==="Audio"){
        // Inspection has already identified MPEG or FLAC. Distinguish the
        // FLAC signature without treating the filename or supplied MIME as truth.
        const bytes=new Uint8Array(await file.slice(0,4).arrayBuffer());
        type=bytes[0]===0x66&&bytes[1]===0x4c&&bytes[2]===0x61&&bytes[3]===0x43?"audio/flac":"audio/mpeg";
      }
      if(!active)return;
      if(!type){setFailed({file,label});return;}
      url=URL.createObjectURL(file.slice(0,file.size,type));
      setSource({file,label,url});
    })().catch(()=>{if(active)setFailed({file,label});});
    return ()=>{
      active=false;
      if(url)URL.revokeObjectURL(url);
    };
  },[file,label]);
  const url=source?.file===file&&source.label===label?source.url:undefined;
  const unavailable=failed?.file===file&&failed.label===label&&failed.url===url;
  const Icon=video?Film:Music2;
  function fail(){
    if(url)URL.revokeObjectURL(url);
    setFailed({file,label,url});
  }
  return <div className={styles.videoPreview+(video?"":" "+styles.audioPreview)} data-testid="tray-file-preview">
    {url&&!unavailable?(video?
      <video className={styles.video} src={url} controls playsInline preload="metadata" aria-label="Video preview"
        onLoadedMetadata={event=>{
          const video=event.currentTarget;
          // Request the first frame without starting playback. Some mobile
          // browsers defer decoding until the viewer taps Play.
          if(video.paused&&video.currentTime===0&&video.duration>0){
            try{video.currentTime=Math.min(0.001,video.duration/2);}catch{/* Native controls still allow playback. */}
          }
        }}
        onError={fail}/>:
      <audio className={styles.audio} src={url} controls preload="metadata" aria-label="Audio preview" onError={fail}/>):
      <div className={styles.videoFallback}>
        <Icon className={styles.icon} strokeWidth={1.65} aria-hidden="true"/>
        <span role="status">{unavailable?kind+" preview isn’t available in this browser.":"Loading "+kind.toLowerCase()+" preview…"}</span>
      </div>}
  </div>;
}

export function TrayFilePreview({file,inspected}:{file:File;inspected:FileInspection}){
  const mime=trayRasterMime(file,inspected);
  const [thumbnail,setThumbnail]=useState<{file:File;url:string;mime:string}>();
  useEffect(()=>{
    if(!mime)return;
    // Use the inspected raster MIME, never the user-supplied one. No document,
    // markup, or SVG is mounted, and the object URL never leaves this view.
    let active=true;
    let url:string|undefined;
    void canDecodeTrayThumbnail(file,mime).then(canDecode=>{
      if(!active||!canDecode)return;
      url=URL.createObjectURL(file.slice(0,file.size,mime));
      setThumbnail({file,url,mime});
    }).catch(()=>{/* Keep the static icon when the header is unreadable. */});
    return ()=>{
      active=false;
      if(url)URL.revokeObjectURL(url);
    };
  },[file,mime]);

  const image=thumbnail?.file===file&&thumbnail.mime===mime?thumbnail:undefined;
  const format=inspected.format;
  if((format==="VIDEO"||format==="AUDIO")&&!inspected.issue)return <LocalMediaPreview file={file} label={inspected.label} video={format==="VIDEO"}/>;
  const Icon=mime||format==="PNG"||format==="JPEG"||format==="WebP"?ImageIcon:
    format==="CSV"||format==="XLSX"?Table2:
    format==="HTML"||format==="JSON"?Code2:
    format==="PDF"||format==="DOCX"||format==="TEXT"?FileText:
    format==="ZIP"?Archive:format==="AUDIO"?Music2:format==="VIDEO"?Film:File;
  const tile=<span className={styles.preview} aria-hidden="true" data-testid="tray-file-preview">
    {image?<img className={styles.thumbnail} src={image.url} alt="" draggable={false} decoding="async" onError={()=>{
      URL.revokeObjectURL(image.url);
      setThumbnail(current=>current?.url===image.url?undefined:current);
    }}/>:<Icon className={styles.icon} strokeWidth={1.65}/>}
  </span>;
  if(format&&previewDocuments.has(format)&&!inspected.issue&&file.size>0)return <div className={styles.documentPreview}>{tile}<DocumentFilePreview file={file} inspected={inspected}/></div>;
  return tile;
}
