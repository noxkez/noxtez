"use client";
import { useEffect,useRef,useState } from "react";
import {inspectRaster} from "@/engine/raster";
import {Range,Color,Copy,saveCanvas,errorText,type EditorProps} from "./common";
import {colorDraft,numberDraft,readEditDraft,textDraft,writeEditDraft} from "./edit-draft";
const defaults:Record<string,number[]>={
 "photo-editor":[100,100,100,0,0],"image-crop":[0,0,85,85],"image-flip":[1,0],
 "screenshot-studio":[8,4,65],"image-watermark":[50,85,9,70],"image-border":[6],
 "image-blur":[7],"photo-pixelate":[30],"meme-maker":[8],"round-image":[50,50]
};
const names:Record<string,string[]>={
 "photo-editor":["Brightness","Contrast","Saturation","Hue","Warmth"],
 "image-crop":["Left","Top","Width","Height"],"screenshot-studio":["Padding","Corners","Shadow"],
 "image-watermark":["Horizontal","Vertical","Size","Opacity"],"image-border":["Border width"],
 "image-blur":["Blur radius"],"photo-pixelate":["Block size"],"meme-maker":["Caption size"],"round-image":["Horizontal","Vertical"]
};
function controlLimits(id:string,i:number){
 const name=names[id]?.[i]??"";
 if(id==="image-flip")return {min:0,max:1};
 return {
  min:id==="image-crop"&&i>=2||["Block size","Caption size","Size"].includes(name)?1:0,
  max:id==="photo-editor"&&i<3?200:name==="Hue"?360:["Padding","Blur radius","Corners","Caption size","Size","Border width"].includes(name)?24:id==="image-crop"&&i<2?99:100,
 };
}
const rgb=(r:number,g:number,b:number)=>"#"+[r,g,b].map(n=>n.toString(16).padStart(2,"0")).join("");
export default function Photo({id,files,editDraftId}:EditorProps){
 const [saved]=useState(()=>readEditDraft(editDraftId));
 const fallback=defaults[id]??[];
 const savedValues=Array.isArray(saved.values)?saved.values:[];
 const [img,setImg]=useState<ImageBitmap>(),[issue,setIssue]=useState("");
 const [values,setValues]=useState(()=>fallback.map((value,i)=>{const {min,max}=controlLimits(id,i);return numberDraft(savedValues[i],min,max,value);}));
 const [tint,setTint]=useState(()=>colorDraft(saved.tint,id==="screenshot-studio"?"#9c89f6":"#ffffff"));
 const [caption,setCaption]=useState(()=>textDraft(saved.caption,id==="meme-maker"?"TOP TEXT":"© My photo"));
 const [bottom,setBottom]=useState(()=>textDraft(saved.bottom,"BOTTOM TEXT"));
 const [colors,setColors]=useState<string[]>([]),[dims,setDims]=useState("");
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{writeEditDraft(editDraftId,{values,tint,caption,bottom});},[editDraftId,values,tint,caption,bottom]);
 useEffect(()=>{
   let closed=false,bitmap:ImageBitmap|undefined;
   void (async()=>{
    await inspectRaster(files[0]);
    bitmap=await createImageBitmap(files[0]);
    if(closed){bitmap.close();return;}
    if(id==="image-colors"){
      const probe=document.createElement("canvas");probe.width=probe.height=100;
      const ctx=probe.getContext("2d")!;ctx.drawImage(bitmap,0,0,100,100);
      const data=ctx.getImageData(0,0,100,100).data,hist=new Map<string,number>();
      for(let i=0;i<data.length;i+=4){if(!data[i+3])continue;const key=rgb(data[i],data[i+1],data[i+2]);hist.set(key,(hist.get(key)??0)+1);}
      const top=[...hist].sort((a,b)=>b[1]-a[1]).slice(0,7).map(x=>x[0]);setColors(top);if(typeof saved.tint!=="string")setTint(top[0]??"#000000");
    }
    setImg(bitmap);
   })().catch(e=>setIssue(errorText(e)));
   return ()=>{closed=true;bitmap?.close();};
 },[files,id,saved]);
 useEffect(()=>{
   if(!img||!ref.current)return;
   const canvas=ref.current,ctx=canvas.getContext("2d")!;
   const [a,b,c,d,e]=values;
   const w=img.width,h=img.height,unit=Math.min(w,h)/100;
   const round=id==="round-image",crop=id==="image-crop",frame=id==="screenshot-studio"||id==="image-border";
   const pad=frame?Math.round(a*unit):0;
   const sx=crop?Math.floor(w*a/100):round?(w-100*unit)*a/100:0,sy=crop?Math.floor(h*b/100):round?(h-100*unit)*b/100:0;
   const sw=crop?Math.max(1,Math.min(w-sx,Math.round(w*c/100))):round?100*unit:w;
   const sh=crop?Math.max(1,Math.min(h-sy,Math.round(h*d/100))):round?100*unit:h;
   if((sw+pad*2)*(sh+pad*2)>32000000){setIssue("Reduce the padding or resize this image first.");return;}
   setIssue("");canvas.width=Math.round(sw)+pad*2;canvas.height=Math.round(sh)+pad*2;
   setDims(canvas.width+" × "+canvas.height+" px");
   ctx.save();
   if(frame){ctx.fillStyle=tint;ctx.fillRect(0,0,canvas.width,canvas.height);}
   if(round){ctx.beginPath();ctx.arc(sw/2,sh/2,sw/2,0,Math.PI*2);ctx.clip();}
   if(id==="screenshot-studio"){
     ctx.shadowBlur=pad*.65;ctx.shadowOffsetY=pad*.22;ctx.shadowColor="rgba(0,0,0,"+c/100+")";
     ctx.fillStyle="#fff";ctx.beginPath();ctx.roundRect(pad,pad,w,h,b*unit);ctx.fill();ctx.shadowColor="transparent";ctx.clip();
   }
   if(id==="image-flip"){ctx.translate(a?w:0,b?h:0);ctx.scale(a?-1:1,b?-1:1);}
   if(id==="photo-editor")ctx.filter="brightness("+a+"%) contrast("+b+"%) saturate("+c+"%) hue-rotate("+d+"deg) sepia("+e+"%)";
   if(id==="image-blur")ctx.filter="blur("+a+"px)";
   if(id==="photo-pixelate"){
     const tiny=document.createElement("canvas");tiny.width=Math.max(1,Math.round(w/a));tiny.height=Math.max(1,Math.round(h/a));
     tiny.getContext("2d")!.drawImage(img,0,0,tiny.width,tiny.height);ctx.imageSmoothingEnabled=false;ctx.drawImage(tiny,0,0,w,h);
   }else ctx.drawImage(img,sx,sy,sw,sh,pad,pad,sw,sh);
   ctx.restore();
   if(id==="image-watermark"||id==="meme-maker"){
     const meme=id==="meme-maker";const fontSize=unit*(meme?a:c);
     ctx.font="900 "+fontSize+"px sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle=tint;
     if(meme){ctx.lineWidth=fontSize*.1;ctx.lineJoin="round";[caption,bottom].forEach((text,i)=>{const y=i?h-fontSize:fontSize;ctx.strokeText(text,w/2,y,w*.94);ctx.fillText(text,w/2,y,w*.94);});}
     else {ctx.globalAlpha=d/100;const tw=Math.min(w*.94,ctx.measureText(caption).width);ctx.fillText(caption,tw/2+(w-tw)*a/100,fontSize/2+(h-fontSize)*b/100,w*.94);}
   }
 },[id,img,values,caption,bottom,tint]);
 const sample=id==="image-colors";
 function preset(ratio:number){
   if(!img)return;const r=img.width/img.height;const x=Math.min(100,100*ratio/r),y=Math.min(100,100*r/ratio);
   setValues([(100-x)/2,(100-y)/2,x,y]);
 }
 return <div className="studio-grid">
   <div className="studio-stack"><div className="canvas-well"><canvas aria-label="Photo preview" ref={ref} style={{cursor:sample?"crosshair":"default"}} onClick={e=>{
    if(!sample)return;const c=e.currentTarget,box=c.getBoundingClientRect();const p=c.getContext("2d")!.getImageData(Math.floor((e.clientX-box.left)*c.width/box.width),Math.floor((e.clientY-box.top)*c.height/box.height),1,1).data;
    setTint(rgb(p[0],p[1],p[2]));
   }}/></div><small>{dims}</small></div>
   <div className="studio-stack">
    {id==="image-crop"&&<div className="visual-row">{["1:1","4:3","16:9","9:16"].map((label,i)=><button className="button button-outline" key={label} onClick={()=>preset([1,4/3,16/9,9/16][i])}>{label}</button>)}</div>}
    {id==="image-flip"&&["Horizontal","Vertical"].map((x,i)=><button key={x} className="button button-outline" aria-pressed={!!values[i]} onClick={()=>setValues(values.map((v,j)=>j===i?1-v:v))}>{x}</button>)}
    {["meme-maker","image-watermark"].includes(id)&&<label className="field">Caption<input maxLength={120} value={caption} onChange={e=>setCaption(e.target.value)}/></label>}
    {id==="meme-maker"&&<label className="field">Bottom caption<input value={bottom} maxLength={120} onChange={e=>setBottom(e.target.value)}/></label>}
    {["meme-maker","image-watermark","image-border","screenshot-studio"].includes(id)&&<Color name="Color" value={tint} onChange={setTint}/>}
    {names[id]?.map((name,i)=><Range name={name} key={name} {...controlLimits(id,i)} value={+values[i].toFixed(2)} onChange={x=>setValues(values.map((v,j)=>j===i?x:v))}/>)}
    {sample?<><p>Tap a pixel to sample its color.</p><div className="swatches">{colors.map(x=><button key={x} aria-label={x} onClick={()=>setTint(x)} style={{background:x}}/>)}</div><Color name="Sample" value={tint} onChange={setTint}/><Copy text={tint} label="Copy HEX"/></>:<>
      {id==="strip-metadata"&&<p>The new PNG is rendered from the visible pixels. Original metadata is excluded.</p>}
      <div className="visual-row"><button className="button button-primary" disabled={!img||!!issue} onClick={()=>saveCanvas(ref.current!,id+".png")}>Download PNG</button>{!!values.length&&<button className="button button-outline" onClick={()=>setValues(defaults[id])}>Reset controls</button>}</div>
    </>}
    {issue&&<p role="alert">{issue}</p>}
   </div></div>;
}
