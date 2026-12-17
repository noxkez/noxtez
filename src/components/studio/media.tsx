"use client";
import {useEffect,useState,useRef} from "react";
import {Range,save,saveCanvas,errorText,type EditorProps} from "./common";

export function exportWav(audio:AudioBuffer,id:string,a:number,b:number){
 const rate=audio.sampleRate;
 const src=Array.from({length:audio.numberOfChannels},(_,i)=>audio.getChannelData(i));
 const channels=id==="audio-mono"?1:src.length;
 const first=id==="audio-trim"?Math.round(a*rate):0,last=id==="audio-trim"?Math.min(audio.length,Math.round(b*rate)):audio.length;
 const speed=id==="audio-speed"?a:1;
 const count=Math.floor((last-first)/speed);
 if(count<1||count*channels>36_000_000)throw Error("Select a valid clip with a later end point, or use a shorter recording.");
 const len=count*channels*2,data=new DataView(new ArrayBuffer(44+len));
 function word(start:number,s:string){for(let i=0;i<s.length;i++)data.setUint8(start+i,s.charCodeAt(i));}
 word(0,"RIFF");data.setUint32(4,len+36,true);word(8,"WAVEfmt ");data.setUint32(16,16,true);data.setUint16(20,1,true);data.setUint16(22,channels,true);
 data.setUint32(24,rate,true);data.setUint32(28,rate*channels*2,true);data.setUint16(32,channels*2,true);data.setUint16(34,16,true);word(36,"data");data.setUint32(40,len,true);
 let gain=1;
 if(id==="audio-normalize"){
   let max=0;for(const samples of src)for(let i=0;i<samples.length;i++)max=Math.max(max,Math.abs(samples[i]));
   if(max)gain=a/100/max;
 }
 for(let i=0;i<count;i++){
   const x=id==="audio-reverse"?audio.length-i-1:first+i*speed;
   const k=Math.floor(x);
   const fade=id==="audio-fade"?Math.min(1,a?i/(a*rate):1,b?(count-i-1)/(b*rate):1):1;
   for(let j=0;j<channels;j++){
     const val=id==="audio-mono"?src.reduce((sum,s)=>sum+s[k],0)/src.length:src[j][k]+((src[j][k+1]??src[j][k])-src[j][k])*(x-k);
     data.setInt16(44+2*(i*channels+j),Math.round(32767*Math.min(1,Math.max(-1,val*gain*fade))),true);
   }
 }
 return new Blob([data.buffer as ArrayBuffer],{type:"audio/wav"});
}
export default function Media({files,id}:EditorProps){
 const video=id==="video-frame";
 const [url,show]=useState(""),[audio,set]=useState<AudioBuffer>(),[issue,error]=useState(""),[result,update]=useState<Blob>(),[preview,setPreview]=useState("");
 const [a,start]=useState(id==="audio-normalize"?95:id==="audio-speed"?1.25:id==="audio-fade"?1:0),[b,end]=useState(1);
 const player=useRef<HTMLVideoElement>(null);
 useEffect(()=>{
   let closed=false;
   const src=URL.createObjectURL(files[0]);show(src);
   if(!video)void (async()=>{
    const ctx=new AudioContext();
    try{const data=await ctx.decodeAudioData(await files[0].arrayBuffer());
      if(data.duration>600||data.numberOfChannels>2)throw Error("Use mono or stereo audio up to 10 minutes.");
      if(!closed){set(data);if(id==="audio-trim")end(+data.duration.toFixed(3));}
    }finally{await ctx.close();}
   })().catch(e=>error(errorText(e)));
   return ()=>{closed=true;URL.revokeObjectURL(src);};
 },[video,files,id]);
 useEffect(()=>{if(!result)return;const src=URL.createObjectURL(result);setPreview(src);return ()=>URL.revokeObjectURL(src);},[result]);
 function frame(){
   const v=player.current;if(!v||!v.videoWidth||v.readyState<2)return error("Wait for a playable video frame.");
   const canvas=document.createElement("canvas");canvas.width=v.videoWidth;canvas.height=v.videoHeight;
   canvas.getContext("2d")!.drawImage(v,0,0);saveCanvas(canvas,"frame.png");
 }
 return <div className="studio-stack">
 {video?<><video muted preload="auto" controls playsInline ref={player} src={url||undefined} onLoadedData={()=>error("")} onError={event=>error("This browser cannot play the selected video. "+(event.currentTarget.error?.message??"Try another format."))}/><button className="button button-primary" onClick={frame}>Save current frame</button></>:<>
 <audio src={url||undefined} controls/>
 {audio&&<>
 <b>{audio.duration.toFixed(2)} seconds · {audio.numberOfChannels} channel(s) · {audio.sampleRate} Hz</b>
 {(id==="audio-trim"||id==="audio-fade")&&<>
 <Range name={id==="audio-trim"?"Start":"Fade in"} unit=" s" value={a} max={+audio.duration.toFixed(3)} step={.01} onChange={x=>{start(x);update(undefined);}}/>
 <Range name={id==="audio-trim"?"End":"Fade out"} unit=" s" value={b} max={+audio.duration.toFixed(3)} step={.01} onChange={x=>{end(x);update(undefined);}}/></>}
 {id==="audio-speed"&&<Range name="Playback speed" unit="×" value={a} min={.5} max={2} step={.05} onChange={x=>{start(x);update(undefined);}}/>}
 {id==="audio-normalize"&&<Range name="Target peak" value={a} unit="%" min={5} onChange={x=>{start(x);update(undefined);}}/>}
 <button className="button button-primary" onClick={()=>{error("");try{update(exportWav(audio,id,a,b));}catch(e){error(errorText(e));}}}>Prepare preview</button>
 {result&&<><audio aria-label="Output audio" src={preview||undefined} controls/><button className="button button-outline" onClick={()=>save(id+".wav",result)}>Download WAV</button></>}
 </>}
 </>}
 {issue&&<p role="alert">{issue}</p>}</div>;
}
