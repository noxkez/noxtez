"use client";
import {useEffect,useRef,useState} from "react";
import {checkAnswer,maxDeckBytes,maxPortableDeckBytes,missedCards,orderCards,portableDeck,readDeck,readPortableDeck,recallLocalKey,resultsCsv,type Attempt,type Card,type RecallSettings} from "@/engine/recall";
import {save} from "./common";

export default function RecallPractice(){
  const [ready,setReady]=useState(false);
  const [source,setSource]=useState(""),[strict,setStrict]=useState(false),[error,setError]=useState("");
  const [mode,setMode]=useState<RecallSettings["mode"]>("practice"),[shuffle,setShuffle]=useState(false);
  const [roundMode,setRoundMode]=useState<RecallSettings["mode"]>("practice");
  const [saved,setSaved]=useState(false),[notice,setNotice]=useState(""),[reviewOnly,setReviewOnly]=useState(false);
  const [deck,setDeck]=useState<Card[]>([]),[round,setRound]=useState<Card[]>([]);
  const [index,setIndex]=useState(0),[attempts,setAttempts]=useState<Attempt[]>([]);
  const [value,setValue]=useState(""),[feedback,setFeedback]=useState<Attempt>();
  const focus=useRef<HTMLTextAreaElement>(null), revision=useRef(0);
  const current=round[index];
  useEffect(()=>{
    try{setSaved(localStorage.getItem(recallLocalKey)!==null);}catch{}
    setReady(true);
  },[]);
  useEffect(()=>{if(current&&!feedback)focus.current?.focus();},[current,feedback]);
  const isTest=roundMode==="test";
  const settings={strict,mode,shuffle};
  function parseCards(){
    return /^\{\s*"format"\s*:\s*"noxtez-recall"/u.test(source.trimStart())?readPortableDeck(source).cards:readDeck(source);
  }
  function loadPortable(text:string){
    const portable=readPortableDeck(text);
    setSource(portableDeck(portable.cards,portable.settings));
    setStrict(portable.settings.strict);setMode(portable.settings.mode);setShuffle(portable.settings.shuffle);
  }
  function actOnDeck(action:"save"|"restore"|"forget"|"export"){
    ++revision.current;setError("");setNotice("");
    try{
      if(action==="restore"){
        const stored=localStorage.getItem(recallLocalKey);
        if(!stored){setSaved(false);throw Error("No deck is saved in this browser.");}
        loadPortable(stored);setNotice("Saved deck restored.");return;
      }
      if(action==="forget"){
        localStorage.removeItem(recallLocalKey);setSaved(false);setNotice("Saved copy removed. The open editor is unchanged.");return;
      }
      const json=portableDeck(parseCards(),settings);
      if(action==="save"){
        localStorage.setItem(recallLocalKey,json);setSaved(true);setNotice("Deck saved in this browser. Practice answers were not saved.");
      }else save("recall-deck.json",new Blob([json],{type:"application/json;charset=utf-8"}));
    }catch(problem){setError((problem as Error).message||"Unable to access browser storage.");}
  }
  function begin(cards:Card[], nextMode=mode){
    setRound(orderCards(cards,shuffle));setRoundMode(nextMode);setReviewOnly(false);
    setIndex(0);setAttempts([]);setValue("");setFeedback(undefined);setError("");
  }
  async function importDeck(file?:File){
    if(!file)return;
    const request=++revision.current;setError("");
    try{
      const json=/\.json$/i.test(file.name)||file.type==="application/json";
      if(file.size>(json?maxPortableDeckBytes:maxDeckBytes))throw Error("Choose a TSV/TXT deck up to 100 KB or a portable JSON deck up to 640 KB.");
      const text=new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());
      if(request===revision.current){
        if(json)loadPortable(text);
        else setSource(text);
        setNotice("");
      }
    }catch(problem){
      if(request===revision.current)setError(problem instanceof TypeError?"Save the deck as UTF-8 and try again.":(problem as Error).message);
    }
  }
  if(!round.length)return <form className="studio-stack" onSubmit={event=>{
    event.preventDefault();++revision.current;
    try{const cards=parseCards();setDeck(cards);begin(cards);}
    catch(problem){setError((problem as Error).message);}
  }}>
    <p>Write or import your own questions and answers. Each nonempty line is one card: separate the question from the answer with a tab or a spaced <code> :: </code>. Separate accepted alternatives with <code>|</code>.</p>
    <label className="field"><span>Open a UTF-8 TSV, TXT or Noxtez JSON deck</span><input type="file" accept=".tsv,.txt,.json,text/plain,text/tab-separated-values,application/json" disabled={!ready} onChange={e=>{
      void importDeck(e.currentTarget.files?.[0]);e.currentTarget.value="";
    }}/></label>
    <label className="field"><span>Your cards</span><textarea rows={8} maxLength={maxPortableDeckBytes} disabled={!ready}
      placeholder={"What does SQL stand for? :: Structured Query Language\nWhich unit equals 1,000 meters? :: kilometer | kilometre"}
      value={source} onChange={e=>{++revision.current;setSource(e.target.value);setError("");}}/></label>
    <label className="field"><span>Session mode</span><select disabled={!ready} value={mode} onChange={event=>setMode(event.target.value as RecallSettings["mode"])}>
      <option value="practice">Practice: feedback after each card</option>
      <option value="test">Test: answers shown after the round</option>
    </select></label>
    <label><input type="checkbox" checked={shuffle} disabled={!ready} onChange={event=>setShuffle(event.target.checked)}/> Shuffle cards each round</label>
    <label><input type="checkbox" checked={strict} disabled={!ready} onChange={e=>setStrict(e.target.checked)}/> Match capitalization exactly</label>
    <p>Answers are checked for exact wording against your accepted alternatives. Extra spaces and line breaks do not matter. Punctuation and meaning are not inferred.</p>
    {error&&<p role="alert" className="form-error">{error}</p>}
    {notice&&<p role="status">{notice}</p>}
    <button type="submit" className="button button-primary" disabled={!ready}>Start {mode==="test"?"test":"practice"}</button>
    <p>Optional: save one deck in this browser, or export the cards and settings for another device. Your practice answers are never saved here.</p>
    <div className="visual-row" role="group" aria-label="Deck files and storage">
      <button type="button" className="button button-outline" disabled={!ready||!source.trim()} onClick={()=>actOnDeck("export")}>Download deck JSON</button>
      <button type="button" className="button button-outline" disabled={!ready||!source.trim()} onClick={()=>actOnDeck("save")}>{saved?"Replace saved deck":"Save deck on this device"}</button>
      {saved&&<>
        <button type="button" className="button button-outline" onClick={()=>actOnDeck("restore")}>Restore saved deck</button>
        <button type="button" className="button button-outline" onClick={()=>actOnDeck("forget")}>Forget saved deck</button>
      </>}
    </div>
  </form>;

  if(!current){
    const missed=missedCards(attempts), correct=attempts.filter(row=>row.status==="correct").length;
    return <section className="studio-stack" aria-label="Practice results">
      <h2>Practice results</h2><p role="status">{correct} correct out of {attempts.length} in this round.</p>
      {missed.length>0&&<label><input type="checkbox" checked={reviewOnly} onChange={event=>setReviewOnly(event.target.checked)}/> Show only cards to review</label>}
      {attempts.filter(row=>!reviewOnly||row.status!=="correct").map(row=><article className="panel" key={row.card.id} style={{padding:12,overflowWrap:"anywhere"}}>
        <strong>{row.card.prompt}</strong>
        <p>{row.status==="correct"?"Correct":row.status==="revealed"?"Revealed":"Not matched"}</p>
        {row.value&&<p>Your answer: {row.value}</p>}
        <p>Accepted: {row.card.answers.join(" | ")}</p>
      </article>)}
      <div className="visual-row">
        {missed.length>0&&<button type="button" className="button button-primary" onClick={()=>begin(missed,"practice")}>Practice missed cards</button>}
        <button type="button" className="button button-outline" onClick={()=>begin(deck)}>Practice full deck</button>
        <button type="button" className="button button-outline" onClick={()=>save("recall-results.csv",new Blob([resultsCsv(attempts)],{type:"text/csv;charset=utf-8"}))}>Download results CSV</button>
        <button type="button" className="button button-outline" onClick={()=>setRound([])}>Edit deck</button>
      </div>
    </section>;
  }
  function answer(attempt:Attempt){
    setAttempts(previous=>[...previous,attempt]);setError("");
    if(isTest){setValue("");setIndex(previous=>previous+1);}else setFeedback(attempt);
  }
  return <form className="studio-stack" onSubmit={event=>{
    event.preventDefault();
    if(feedback){setFeedback(undefined);setValue("");setIndex(index+1);return;}
    try{answer(checkAnswer(current,value,strict));}
    catch(problem){setError((problem as Error).message);}
  }}>
    <p>Card {index+1} of {round.length}{isTest?" · Test mode":""}</p>
    <h2 style={{overflowWrap:"anywhere"}}>{current.prompt}</h2>
    <label className="field"><span>Your answer</span><textarea ref={focus} rows={3} maxLength={1000} readOnly={!!feedback} value={value}
      onChange={e=>{setValue(e.target.value);setError("");}}/></label>
    {error&&<p role="alert" className="form-error">{error}</p>}
    {feedback&&<p role="status" style={{overflowWrap:"anywhere"}}>{feedback.status==="correct"?"Correct.":feedback.status==="revealed"?"Revealed.":"Not matched."} Accepted: {current.answers.join(" | ")}</p>}
    <div className="visual-row">
      <button type="submit" className="button button-primary">{feedback?(index+1===round.length?"See results":"Next card"):isTest?"Submit answer":"Check answer"}</button>
      {!feedback&&!isTest&&<button type="button" className="button button-outline" onClick={()=>answer({card:current,value,status:"revealed"})}>Reveal answer</button>}
    </div>
  </form>;
}
