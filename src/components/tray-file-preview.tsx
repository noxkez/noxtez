"use client";

import {Archive,Code2,File,FileText,Film,Image as ImageIcon,Music2,Table2} from "lucide-react";
import {useEffect,useState} from "react";
import type {FileInspection} from "@/lib/files";
import {canDecodeTrayThumbnail,trayRasterMime} from "@/lib/tray-preview";
import styles from "./tray-file-preview.module.css";

export {trayFileDetails} from "@/lib/tray-preview";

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
  const Icon=mime||format==="PNG"||format==="JPEG"||format==="WebP"?ImageIcon:
    format==="CSV"||format==="XLSX"?Table2:
    format==="HTML"||format==="JSON"?Code2:
    format==="PDF"||format==="DOCX"||format==="TEXT"?FileText:
    format==="ZIP"?Archive:format==="AUDIO"?Music2:format==="VIDEO"?Film:File;
  return <span className={styles.preview} aria-hidden="true" data-testid="tray-file-preview">
    {image?<img className={styles.thumbnail} src={image.url} alt="" draggable={false} decoding="async" onError={()=>{
      URL.revokeObjectURL(image.url);
      setThumbnail(current=>current?.url===image.url?undefined:current);
    }}/>:<Icon className={styles.icon} strokeWidth={1.65}/>}
  </span>;
}
