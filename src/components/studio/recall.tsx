"use client";
import {useEffect,useRef,useState} from "react";
import {checkAnswer,maxDeckBytes,missedCards,readDeck,resultsCsv,type Attempt,type Card} from "@/engine/recall";
import {save} from "./common";

export default function RecallPractice(){
  const [ready,setReady]=useState(false);
  const [source,setSource]=useState(""),[strict,setStrict]=useState(false),[error,setError]=useState("");
  const [deck,setDeck]=useState<Card[]>([]),[round,setRound]=useState<Card[]>([]);
  const [index,setIndex]=useState(0),[attempts,setAttempts]=useState<Attempt[]>([]);
  const [value,setValue]=useState(""),[feedback,setFeedback]=useState<Attempt>();
  const focus=useRef<HTMLTextAreaElement>(null), revision=useRef(0);
  const current=round[index];
  useEffect(()=>setReady(true),[]);
  useEffect(()=>{if(current&&!feedback)focus.current?.focus();},[current,feedback]);
  function begin(cards:Card[]){
    setRound(cards);setIndex(0);setAttempts([]);setValue("");setFeedback(undefined);setError("");
  }
  async function importDeck(file?:File){
    if(!file)return;
    const request=++revision.current;setError("");
    try{
      if(file.size>maxDeckBytes)throw Error("Choose a UTF-8 TSV or TXT file up to 100 KB.");
      const text=new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());
      if(request===revision.current)setSource(text);
    }catch(problem){
      if(request===revision.current)setError(problem instanceof TypeError?"Save the deck as UTF-8 and try again.":(problem as Error).message);
    }
  }
  if(!round.length)return <form className="studio-stack" onSubmit={event=>{
    event.preventDefault();++revision.current;
    try{const cards=readDeck(source);setDeck(cards);begin(cards);}
    catch(problem){setError((problem as Error).message);}
  }}>
    <p>Write or import your own questions and answers. Each nonempty line is one card: separate the question from the answer with a tab or a spaced <code> :: </code>. Separate accepted alternatives with <code>|</code>.</p>
    <label className="field"><span>Open a UTF-8 TSV or TXT deck</span><input type="file" accept=".tsv,.txt,text/plain,text/tab-separated-values" disabled={!ready} onChange={e=>{
      void importDeck(e.currentTarget.files?.[0]);e.currentTarget.value="";
    }}/></label>
    <label className="field"><span>Your cards</span><textarea rows={8} maxLength={maxDeckBytes} disabled={!ready}
      placeholder={"What does SQL stand for? :: Structured Query Language\nWhich unit equals 1,000 meters? :: kilometer | kilometre"}
      value={source} onChange={e=>{++revision.current;setSource(e.target.value);setError("");}}/></label>
    <label><input type="checkbox" checked={strict} disabled={!ready} onChange={e=>setStrict(e.target.checked)}/> Match capitalization exactly</label>
    <p>Answers are checked for exact wording against your accepted alternatives. Extra spaces and line breaks do not matter. Punctuation and meaning are not inferred.</p>
    {error&&<p role="alert" className="form-error">{error}</p>}
    <button type="submit" className="button button-primary" disabled={!ready}>Start practice</button>
  </form>;

  if(!current){
    const missed=missedCards(attempts), correct=attempts.filter(row=>row.status==="correct").length;
    return <section className="studio-stack" aria-label="Practice results">
      <h2>Practice results</h2><p role="status">{correct} correct out of {attempts.length} in this round.</p>
      {attempts.map(row=><article className="panel" key={row.card.id} style={{padding:12,overflowWrap:"anywhere"}}>
        <strong>{row.card.prompt}</strong>
        <p>{row.status==="correct"?"Correct":row.status==="revealed"?"Revealed":"Not matched"}</p>
        {row.value&&<p>Your answer: {row.value}</p>}
        <p>Accepted: {row.card.answers.join(" | ")}</p>
      </article>)}
      <div className="visual-row">
        {missed.length>0&&<button type="button" className="button button-primary" onClick={()=>begin(missed)}>Practice missed cards</button>}
        <button type="button" className="button button-outline" onClick={()=>begin(deck)}>Practice full deck</button>
        <button type="button" className="button button-outline" onClick={()=>save("recall-results.csv",new Blob([resultsCsv(attempts)],{type:"text/csv;charset=utf-8"}))}>Download results CSV</button>
        <button type="button" className="button button-outline" onClick={()=>setRound([])}>Edit deck</button>
      </div>
    </section>;
  }
  function answer(attempt:Attempt){
    setFeedback(attempt);setAttempts(previous=>[...previous,attempt]);setError("");
  }
  return <form className="studio-stack" onSubmit={event=>{
    event.preventDefault();
    if(feedback){setFeedback(undefined);setValue("");setIndex(index+1);return;}
    try{answer(checkAnswer(current,value,strict));}
    catch(problem){setError((problem as Error).message);}
  }}>
    <p>Card {index+1} of {round.length}</p>
    <h2 style={{overflowWrap:"anywhere"}}>{current.prompt}</h2>
    <label className="field"><span>Your answer</span><textarea ref={focus} rows={3} maxLength={1000} readOnly={!!feedback} value={value}
      onChange={e=>{setValue(e.target.value);setError("");}}/></label>
    {error&&<p role="alert" className="form-error">{error}</p>}
    {feedback&&<p role="status" style={{overflowWrap:"anywhere"}}>{feedback.status==="correct"?"Correct.":feedback.status==="revealed"?"Revealed.":"Not matched."} Accepted: {current.answers.join(" | ")}</p>}
    <div className="visual-row">
      <button type="submit" className="button button-primary">{feedback?(index+1===round.length?"See results":"Next card"):"Check answer"}</button>
      {!feedback&&<button type="button" className="button button-outline" onClick={()=>answer({card:current,value,status:"revealed"})}>Reveal answer</button>}
    </div>
  </form>;
}
