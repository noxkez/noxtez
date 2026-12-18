"use client";
import {useEffect,useState} from "react";
import {compareKeywordEvidence,practicePrompts,starPrompts} from "@/engine/career";
import {type EditorProps} from "./common";

function KeywordEvidence(){
  const [job,setJob]=useState(""), [resume,setResume]=useState(""), [terms,setTerms]=useState("");
  const [result,setResult]=useState<ReturnType<typeof compareKeywordEvidence>>();
  const [error,setError]=useState("");
  function update(setter:(value:string)=>void,value:string){setter(value);setResult(undefined);setError("");}
  return <form className="studio-stack" onSubmit={event=>{
    event.preventDefault();setResult(undefined);setError("");
    try{setResult(compareKeywordEvidence(job,resume,terms));}
    catch(problem){setError((problem as Error).message);}
  }}>
    <p>Paste plain text only, then enter terms from the job description. No uploads, no AI, and no candidate rating.</p>
    <div className="studio-grid">
      <label className="field"><span>Job description</span><textarea rows={8} maxLength={60000} value={job} onChange={e=>update(setJob,e.target.value)}/></label>
      <label className="field"><span>Your résumé text</span><textarea rows={8} maxLength={60000} value={resume} onChange={e=>update(setResume,e.target.value)}/></label>
    </div>
    <label className="field"><span>Terms to verify (one per line)</span><textarea rows={4} maxLength={3000} placeholder={"SQL\nPower BI\nPostgreSQL | Postgres"} value={terms} onChange={e=>update(setTerms,e.target.value)}/></label>
    <p>Use a vertical bar between alternatives. Matches ignore capitalization and accept spaces or tabs within a phrase on the same line. “Not found” only means the wording was not present. Don’t add skills you haven’t used.</p>
    <button type="submit" className="button button-primary">Find keyword evidence</button>
    {error&&<p className="form-error" role="alert">{error}</p>}
    {result&&<section className="studio-stack" aria-label="Keyword evidence">
      <h2>Keyword evidence</h2>
      <p role="status">{result.length} {result.length===1?"term":"terms"} checked. First matching line shown for each document.</p>
      {result.map(row=><article className="result-block studio-stack" key={row.term}>
        <h3 style={{overflowWrap:"anywhere"}}>{row.term}</h3>
        <div className="studio-grid">
          {([["Job description",row.job],["Résumé",row.resume]] as const).map(([label,evidence])=><section className="studio-stack" key={label}>
            <strong>{label}</strong>
            {evidence?<p style={{overflowWrap:"anywhere"}}>Line {evidence.line}: {evidence.excerpt}</p>:<p>Not found</p>}
          </section>)}
        </div>
      </article>)}
    </section>}
  </form>;
}

type Track=keyof typeof practicePrompts;
function InterviewPractice(){
  const [track,setTrack]=useState<Track>("Behavioral"),[index,setIndex]=useState(0);
  const [notes,setNotes]=useState<Record<string,string>>({});
  const [started,start]=useState<number>(),[elapsed,store]=useState(0),[clock,setClock]=useState(0);
  const prompts=practicePrompts[track], key=track+"-"+index;
  useEffect(()=>{
    if(started===undefined)return;
    const tick=()=>setClock(Math.max(0,performance.now()-started));
    const timer=setInterval(tick,200);
    return ()=>clearInterval(timer);
  },[started]);
  const seconds=Math.floor((elapsed+clock)/1000);
  return <div className="studio-stack">
    <p>Practice a spoken answer, then review your STAR notes. Notes stay in this tab until you close or reload it. No audio is recorded.</p>
    <label className="field"><span>Practice track</span><select value={track} onChange={event=>{setTrack(event.target.value as Track);setIndex(0);start(undefined);store(0);setClock(0);}}>
      {Object.keys(practicePrompts).map(option=><option key={option}>{option}</option>)}
    </select></label>
    <p>Prompt {index+1} of {prompts.length}</p>
    <h2>{prompts[index]}</h2>
    <div className="visual-row">
      <button type="button" className="button button-outline" disabled={!index} onClick={()=>{setIndex(index-1);start(undefined);store(0);setClock(0);}}>Previous prompt</button>
      <button type="button" className="button button-outline" disabled={index+1>=prompts.length} onClick={()=>{setIndex(index+1);start(undefined);store(0);setClock(0);}}>Next prompt</button>
    </div>
    <div className="visual-row" aria-label="Practice timer" role="group">
      <span role="timer">{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,"0")}</span>
      {started===undefined?<button type="button" className="button button-primary" onClick={()=>start(performance.now())}>{elapsed?"Resume timer":"Start timer"}</button>:
        <button type="button" className="button button-primary" onClick={()=>{store(elapsed+performance.now()-started);start(undefined);setClock(0);}}>Pause timer</button>}
      <button type="button" className="button button-outline" onClick={()=>{start(undefined);store(0);setClock(0);}}>Reset timer</button>
    </div>
    <div className="studio-grid">
      {starPrompts.map(([step,placeholder])=><label className="field" key={step}><span>{step}</span>
        <textarea rows={3} maxLength={2000} placeholder={placeholder} value={notes[key+"-"+step]??""} onChange={event=>{
          const value=event.target.value;setNotes(old=>({...old,[key+"-"+step]:value}));
        }}/>
      </label>)}
    </div>
  </div>;
}
export default function Career({id}:EditorProps){
  return id==="interview-practice"?<InterviewPractice/>:<KeywordEvidence/>;
}
