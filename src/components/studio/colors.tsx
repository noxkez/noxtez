"use client";
import { useEffect, useState, type PointerEvent } from "react";
import { Pipette, Shuffle } from "lucide-react";
import { Color,Copy,Range,type EditorProps } from "./common";
import ColorJS from "colorjs.io";
function hsv(hex:string){
 const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
 const [r,g,b]=rgb,v=Math.max(...rgb),delta=v-Math.min(...rgb);
 return [delta?((v===r?(g-b)/delta:v===g?(b-r)/delta+2:(r-g)/delta+4)*60+360)%360:0,v?delta/v*100:0,v*100];
}
function color([h,s,v]:number[]){
 const ch=(n:number)=>{const k=(n+h/60)%6;return Math.round(255*v/100*(1-s/100*Math.max(0,Math.min(k,4-k,1)))).toString(16).padStart(2,"0");};
 return "#"+ch(5)+ch(3)+ch(1);
}
export default function Colors({id,files}:EditorProps){
 const [mix,pick]=useState(hsv(id==="contrast-studio"?"#222038":"#7443dc"));
 const hex=color(mix),[h,s,v]=mix;
 const [raw,setRaw]=useState(hex);
 const [end,setEnd]=useState(id==="contrast-studio"?"#fbf5e5":"#ec9879");
 const [a,setA]=useState(12),[b,setB]=useState(22),[c,setC]=useState(34),[d,setD]=useState(6),[opacity,setOpacity]=useState(35);
 const [mode,setMode]=useState(0),[notice,setNotice]=useState(""),[eye,setEye]=useState(false);
 const [saved,setSaved]=useState<string[]>(["#fdc459","#17b58a","#4285eb","#754bdb","#e24467","#212128"]);
 function change(m:number[]){pick(m);setRaw(color(m));}
 function fromHex(value:string){
  setRaw(value);const clean=value.trim().replace(/^#/,"");
  if(/^([a-f\d]{6}|[a-f\d]{3})$/i.test(clean))pick(hsv("#"+(clean.length===3?[...clean].map(x=>x+x).join(""):clean)));
 }
 useEffect(()=>{setEye("EyeDropper" in window);if(files[0])void files[0].text().then(fromHex);},[files]);
 function move(e:PointerEvent<HTMLDivElement>){
  const box=e.currentTarget.getBoundingClientRect();
  const clamp=(n:number)=>Math.max(0,Math.min(100,n*100));
  change([h,clamp((e.clientX-box.left)/box.width),clamp(1-(e.clientY-box.top)/box.height)]);
 }
 const picker=<><div className="color-plane" style={{backgroundColor:color([h,100,100])}} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);move(e);}} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))move(e);}}><span style={{left:s+"%",top:100-v+"%",background:hex}}/></div>
  <input type="range" className="color-hue" min={0} max={359} aria-label="Hue" value={Math.round(h)} onChange={e=>change([+e.target.value,s,v])}/>
  <div className="field-grid"><Range name="Saturation" unit="%" value={Math.round(s)} onChange={x=>change([h,x,v])}/><Range name="Brightness" unit="%" value={Math.round(v)} onChange={x=>change([h,s,x])}/></div></>;
 const obj=new ColorJS(hex);
 const controls=<><Color name="Main color" value={hex} onChange={fromHex}/>
  <div className="visual-row"><label className="field grow"><span>HEX</span><input maxLength={7} value={raw} onChange={e=>fromHex(e.target.value)} onBlur={()=>setRaw(hex)}/></label><Copy text={hex.toUpperCase()} label="Copy HEX"/></div>
  {!/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(raw)&&<p className="muted">Enter three or six HEX digits.</p>}
  <div className="visual-row"><button className="button button-outline" onClick={()=>change([Math.random()*360,45+Math.random()*50,65+Math.random()*35])}><Shuffle size={15}/>Shuffle</button>
  {eye&&<button className="button button-outline" onClick={async()=>{
    const api=window as unknown as {EyeDropper:new()=>{open:()=>Promise<{sRGBHex:string}>}};
    try{fromHex((await new api.EyeDropper().open()).sRGBHex);setNotice("");}catch{setNotice("Screen picker closed.");}
  }}><Pipette size={15}/>Pick from screen</button>}</div><small role="status">{notice}</small></>;
 if(id==="hex-color-picker")return <div className="studio-grid"><div className="studio-stack">{picker}
 <div className="swatches">{saved.map(x=><button key={x} aria-label={"Select "+x} title={x} style={{background:x}} onClick={()=>fromHex(x)}/>)}</div>
 <button className="button button-outline" onClick={()=>setSaved([hex,...saved.filter(x=>x!==hex)].slice(0,10))}>Pin swatch</button></div>
 <div className="studio-stack">{controls}{["srgb","hsl","oklch"].map(space=>{const label=obj.to(space).toString({precision:5,format:space==="srgb"?"rgb":space});return <div className="copy-line" key={space}><code>{label}</code><Copy text={label}/></div>;})}</div></div>;
 if(id==="palette-studio"){
   const modes=["Analogous","Complementary","Triad","Shades"];
   const colors=Array.from({length:5},(_,i)=>color([(h+[30,180,120,0][mode]*(i-2)+720)%360,Math.max(0,Math.min(100,s+(i-2)*7)),Math.max(0,Math.min(100,v-(i-2)*(mode===3?18:9)))]));
   return <div className="studio-stack"><div className="palette-bars">{colors.map((x,i)=><div key={i}><span style={{background:x}}/><b>{x}</b><Copy text={x}/></div>)}</div>
    <div className="visual-row">{modes.map((x,i)=><button key={x} className="button button-outline" aria-pressed={mode===i} onClick={()=>setMode(i)}>{x}</button>)}</div>{controls}<Copy text={colors.map((x,i)=>"--color-"+(i+1)+": "+x+";").join("\n")} label="Copy CSS palette"/></div>;
 }
 const gradient=id==="gradient-builder",contrast=id==="contrast-studio",shadow=id==="shadow-designer";
 const value=gradient?(mode?"radial-gradient(circle, ":"linear-gradient("+a+"deg, ")+hex+", "+end+")":shadow?a+"px "+b+"px "+c+"px "+d+"px "+hex+Math.round(opacity*2.55).toString(16).padStart(2,"0"):[a,b,c,d].join("px ")+"px";
 const css=(gradient?"background":shadow?"box-shadow":"border-radius")+": "+value+";";
 const ratio=obj.contrast(new ColorJS(end),"WCAG21");
 return <div className="studio-grid"><div className="studio-stack">
  <div className="design-preview" style={{background:gradient?value:contrast?end:undefined}}>
    {contrast?<b style={{color:hex,fontSize:b}}>The quick brown fox jumps over the lazy dog.</b>:!gradient&&<div style={{width:shadow?"55%":opacity+"%",height:160,borderRadius:shadow?16:value,background:shadow?"var(--surface)":hex,boxShadow:shadow?value:undefined}}/>}
  </div>
  {contrast?<h2>{ratio.toFixed(2)}:1 · {ratio>=4.5?"AA for normal text":ratio>=3?"AA for large text only":"Low contrast"}</h2>:<div className="copy-line"><code>{css}</code><Copy text={css}/></div>}</div>
  <div className="studio-stack">{controls}
  {(gradient||contrast)&&<Color value={end} name={gradient?"End color":"Background"} onChange={setEnd}/>}
  {gradient?<><button className="button button-outline" onClick={()=>setMode(1-mode)}>{mode?"Use linear gradient":"Use radial gradient"}</button>{!mode&&<Range name="Angle" value={a} max={360} onChange={setA}/>}</>:contrast?<Range name="Font size" min={12} max={72} value={b} onChange={setB}/>:<>
  {(shadow?["Horizontal","Vertical","Blur","Spread","Opacity"]:["Top left","Top right","Bottom right","Bottom left","Width"]).map((name,i)=><Range key={name} name={name} value={[a,b,c,d,opacity][i]} min={shadow&&[0,1,3].includes(i)?-50:!shadow&&i===4?10:0} onChange={[setA,setB,setC,setD,setOpacity][i]} unit={i===4?"%":"px"}/>)}</>}
  </div></div>;
}
