"use client";
import {useEffect,useRef,useState} from "react";
import {AudioLines, CircleStop, Play} from "lucide-react";
import {matchingLocalVoices,speechLanguages,type SpeechLanguage} from "@/engine/local-voice";

export default function RegionalVoice(){
  const [language,setLanguage]=useState<SpeechLanguage>("te");
  const [script,setScript]=useState("");
  const [voices,setVoices]=useState<SpeechSynthesisVoice[]>([]);
  const [wanted,setWanted]=useState("");
  const [rate,setRate]=useState(1);
  const [available,setAvailable]=useState<boolean|null>(null);
  const [status,setStatus]=useState("");
  const [playing,setPlaying]=useState(false);
  const current=useRef<SpeechSynthesisUtterance|null>(null);
  const choices=matchingLocalVoices(voices,language);
  const voice=choices.find(v=>v.voiceURI===wanted)??choices[0];
  useEffect(()=>{
    const synth=window.speechSynthesis;
    setAvailable(!!synth&&typeof SpeechSynthesisUtterance==="function");
    if(!synth)return;
    const refresh=()=>setVoices(synth.getVoices());
    refresh();
    synth.addEventListener("voiceschanged",refresh);
    return ()=>{
      synth.removeEventListener("voiceschanged",refresh);
      if(current.current){current.current=null;synth.cancel();}
    };
  },[]);
  function stop(){
    if(current.current){current.current=null;window.speechSynthesis.cancel();}
    setPlaying(false);setStatus("");
  }
  function speak(){
    if(!available||!voice||!script.trim())return;
    stop();
    const utterance=new SpeechSynthesisUtterance(script.trim());
    utterance.voice=voice;
    utterance.lang=voice.lang;
    utterance.rate=rate;
    current.current=utterance;
    setPlaying(true);setStatus("Starting local playback…");
    utterance.onstart=()=>{if(current.current===utterance)setStatus("Playing.");};
    const finish=(message:string)=>{if(current.current!==utterance)return;current.current=null;setPlaying(false);setStatus(message);};
    utterance.onend=()=>finish("Playback finished.");
    utterance.onerror=()=>finish("The selected voice could not play this script. Try a different installed voice.");
    try{window.speechSynthesis.speak(utterance);}catch{finish("This browser could not start playback.");}
  }
  return <div className="panel" style={{padding:"clamp(16px, 3vw, 28px)",display:"grid",gap:16,minWidth:0}}>
    <div><h2><AudioLines size={20} aria-hidden="true"/> Script preview</h2><p>Hear how an appointment reminder or other short message sounds before you use it. This tool reads your script, not a translation, and never places calls.</p></div>
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%, 220px),1fr))",gap:12}}>
      <label className="field"><span>Language</span><select value={language} onChange={e=>{stop();setLanguage(e.target.value as SpeechLanguage);setWanted("");}}>
        {Object.entries(speechLanguages).map(([key,entry])=><option key={key} value={key}>{entry.name}</option>)}
      </select></label>
      <label className="field"><span>Installed voice</span><select disabled={!voice} value={voice?.voiceURI??""} onChange={e=>{stop();setWanted(e.target.value);}}>
        {choices.length?choices.map(v=><option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>):<option value="">No matching local voice</option>}
      </select></label>
    </div>
    {available===false?<p role="status">This browser doesn’t support speech playback.</p>:available&& !voice?<p role="status">No local {speechLanguages[language].name} voice is installed. Add one in your device’s speech settings, then reload. Noxtez won’t send your text to a remote voice or substitute another language.</p>:null}
    <div className="visual-row">
      <button type="button" className="button button-outline" onClick={()=>{stop();setScript(speechLanguages[language].examples[0]);}}>Load reminder example</button>
      <button type="button" className="button button-outline" onClick={()=>{stop();setScript(speechLanguages[language].examples[1]);}}>Load acknowledgement example</button>
    </div>
    <label className="field"><span>Script (up to 500 characters)</span><textarea rows={5} maxLength={500} lang={speechLanguages[language].tag} value={script} onChange={e=>{stop();setScript(e.target.value);}}/></label>
    <label className="field"><span>Speed</span><select value={rate} onChange={e=>{stop();setRate(+e.target.value);}}>
      <option value={0.75}>Slow (0.75×)</option><option value={1}>Normal (1×)</option><option value={1.25}>Fast (1.25×)</option>
    </select></label>
    <div className="visual-row">
      <button type="button" className="button button-primary" disabled={!voice||!script.trim()||playing} onClick={speak}><Play size={17}/>Play script</button>
      <button type="button" disabled={!playing} className="button button-outline" onClick={stop}><CircleStop size={17}/>Stop</button>
    </div>
    <p role="status" aria-live="polite">{status}</p>
  </div>;
}
