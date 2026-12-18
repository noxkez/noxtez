"use client";
import {useEffect, useRef, useState} from "react";
import {convertSubtitles,formatSubtitleEditTime,parseSubtitleEditTime,type SubtitleFormat,type SubtitleTimingOptions} from "@/engine/subtitles";
import {save,type EditorProps} from "./common";

const emptyAnchors={sourceStart:"",targetStart:"",sourceEnd:"",targetEnd:""};
type CueEditTimes = NonNullable<SubtitleTimingOptions["cueTimes"]>;
type Cue = ReturnType<typeof convertSubtitles>["cues"][number];

function CuePreview({cue,onApply,onReset,edited}:{cue:Cue;onApply:(start:number,end:number)=>void;onReset:()=>void;edited:boolean}) {
  const [start,setStart]=useState(formatSubtitleEditTime(cue.start));
  const [end,setEnd]=useState(formatSubtitleEditTime(cue.end));
  const [issue,setIssue]=useState("");
  return <div className="studio-stack">
    <pre className="answer" style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{cue.text}</pre>
    <div className="visual-row">
      <label className="field grow">Cue start<input value={start} onChange={event=>{setStart(event.target.value);setIssue("");}} placeholder="00:00:01.250" spellCheck={false}/></label>
      <label className="field grow">Cue end<input value={end} onChange={event=>{setEnd(event.target.value);setIssue("");}} placeholder="00:00:04.000" spellCheck={false}/></label>
    </div>
    <p>Edit times on the output timeline. Use HH:MM:SS.mmm. The caption text is left unchanged.</p>
    <div className="visual-row">
      <button type="button" className="button button-primary" onClick={()=>{try{onApply(parseSubtitleEditTime(start),parseSubtitleEditTime(end));setIssue("");}catch(error){setIssue((error as Error).message);}}}>Apply cue times</button>
      {edited&&<button type="button" className="button button-outline" onClick={()=>{try{onReset();setIssue("");}catch(error){setIssue((error as Error).message);}}}>Reset this cue</button>}
    </div>
    {issue&&<p role="alert" className="form-error">{issue}</p>}
  </div>;
}

export default function SubtitleStudio({files}:EditorProps) {
  const [source, setSource] = useState("");
  const [format, setFormat] = useState<SubtitleFormat>("vtt");
  const [offset, setOffset] = useState("0");
  const [timingMode,setTimingMode] = useState<"offset"|"anchors">("offset");
  const [anchors,setAnchors] = useState(emptyAnchors);
  const [cueTimes,setCueTimes] = useState<CueEditTimes>({});
  const [selectedCue,setSelectedCue] = useState(1);
  const [cueField,setCueField] = useState("1");
  const [readingLimit, setReadingLimit] = useState("20");
  const [reading,setReading] = useState(false);
  const [result, setResult] = useState<ReturnType<typeof convertSubtitles>>();
  const [error, setError] = useState("");
  const [filename, setFilename] = useState("subtitles");
  const revision = useRef(0);
  const previewTitle=useRef<HTMLHeadingElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => { setReady(true); }, []);

  function clearResult() {
    setResult(undefined); setError("");
  }
  function resetTimingEdits() {
    clearResult();setCueTimes({});setSelectedCue(1);setCueField("1");
  }
  function goToCue(n:number) {
    if(!result||!Number.isSafeInteger(n)||n<1||n>result.cueCount)return;
    setSelectedCue(n);setCueField(String(n));
  }
  function convertCurrent(edits:CueEditTimes) {
    let timing:SubtitleTimingOptions = {cueTimes:edits};
    if(timingMode==="anchors"){
      const {sourceStart,sourceEnd,targetStart,targetEnd}=anchors;
      timing={...timing,anchors:{
        sourceStart:parseSubtitleEditTime(sourceStart), sourceEnd:parseSubtitleEditTime(sourceEnd),
        targetStart:parseSubtitleEditTime(targetStart), targetEnd:parseSubtitleEditTime(targetEnd),
      }};
    } else if (offset.trim() && !/^[+-]?\d+$/.test(offset.trim())) {
      throw new Error("Enter a whole number of milliseconds.");
    }
    return convertSubtitles(source,format,timingMode==="anchors"?0:Number(offset),Number(readingLimit),timing);
  }
  function changeCue(next:CueEditTimes) {
    const converted=convertCurrent(next);
    setCueTimes(next);setResult(converted);setError("");
  }
  async function importFile(file?: File) {
    if (!file) return;
    const request = ++revision.current;
    clearResult();
    setReading(true);
    try {
      if (!file.size || file.size > 4_000_000) throw new Error("Choose a UTF-8 subtitle file of up to 4 MB.");
      if (!/\.(srt|vtt)$/i.test(file.name)) throw new Error("Choose an SRT or WebVTT file.");
      const content = new TextDecoder("utf-8", {fatal:true}).decode(await file.arrayBuffer());
      if (request !== revision.current) return;
      if (content.length > 1_000_000) throw new Error("Use subtitles of up to 1 million characters.");
      setSource(content);resetTimingEdits();
      setFilename(file.name.replace(/\.[^.]+$/, ""));
      setFormat(/\.vtt$/i.test(file.name) ? "srt" : "vtt");
      clearResult();
    } catch (problem) {
      if (request === revision.current) setError(problem instanceof TypeError
        ? "This file is not UTF-8. Save it as UTF-8 and try again."
        : (problem instanceof Error ? problem.message : "Could not open this file."));
    } finally { if (request===revision.current) setReading(false); }
  }
  useEffect(() => {
    void importFile(files[0]);
    return () => { revision.current++; };
  }, [files]);
  function download() {
    if (!result) return;
    const file = new Blob([result.text], {type: format === "vtt" ? "text/vtt;charset=utf-8" : "application/x-subrip;charset=utf-8"});
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url; link.download = filename + "." + format; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <form className="studio-stack" onSubmit={event => {
    event.preventDefault();
    ++revision.current; clearResult();
    try {
      setResult(convertCurrent(cueTimes));setSelectedCue(1);setCueField("1");
    } catch (problem) { setError((problem as Error).message); }
  }}>
    <p>Open a UTF-8 subtitle file or paste existing captions. Telugu, Kannada, Hindi, Tamil and other scripts stay as written. This converts and reviews existing captions; it does not transcribe or translate.</p>
    <label className="field">Subtitle file (.srt or .vtt)
      <input type="file" disabled={!ready} accept=".srt,.vtt,application/x-subrip,text/vtt" onChange={event => {
        void importFile(event.currentTarget.files?.[0]); event.currentTarget.value = "";
      }}/>
    </label>
    <label className="field">Subtitle text
      <textarea rows={9} disabled={!ready || reading} maxLength={1000000} value={source} onChange={event => {
        ++revision.current; setSource(event.target.value); resetTimingEdits();
      }} spellCheck={false} placeholder="Paste SRT or WebVTT subtitles"/>
    </label>
    <div className="visual-row">
    <label className="field grow">Output format
      <select disabled={!ready} value={format} onChange={event => {setFormat(event.target.value as SubtitleFormat);clearResult();}}>
        <option value="vtt">WebVTT (.vtt)</option><option value="srt">SubRip (.srt)</option>
      </select>
    </label>
    <label className="field grow">Timing adjustment
      <select value={timingMode} disabled={!ready} onChange={event=>{setTimingMode(event.target.value as "offset"|"anchors");resetTimingEdits();}}>
        <option value="offset">Fixed offset</option><option value="anchors">Two-point sync</option>
      </select>
    </label>
    <label className="field grow">Reading-speed limit
      <input type="number" min="1" max="100" value={readingLimit} onChange={event=>{setReadingLimit(event.target.value);clearResult();}} required/>
    </label>
    </div>
    {timingMode==="offset"?<>
      <label className="field">Timing offset (milliseconds)
        <input type="text" disabled={!ready} value={offset} onChange={event=>{setOffset(event.target.value);resetTimingEdits();}}/>
      </label>
      <p>A fixed offset shifts every caption by the same amount. Use a negative value to move captions earlier.</p>
    </>:<>
      <p>Match two moments in the original captions to the corresponding times in your video. Choose points far apart to correct gradual drift. Enter HH:MM:SS.mmm.</p>
      {([["First caption time","sourceStart"],["First matching video time","targetStart"],["Second caption time","sourceEnd"],["Second matching video time","targetEnd"]] as const).map(([label,key],i)=><label className="field" key={key}>
        {label}<input value={anchors[key]} disabled={!ready} placeholder={i<2?"00:00:01.000":"00:00:30.000"} spellCheck={false} onChange={event=>{setAnchors({...anchors,[key]:event.target.value});resetTimingEdits();}}/>
      </label>)}
    </>}
    <p>Styling and positioning may not carry across subtitle formats.</p>
    <button className="button button-primary" type="submit" disabled={!ready || reading || !source.trim()}>Convert subtitles</button>
    {reading && <p role="status">Reading local captions…</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {result && <>
      <p role="status">{result.cueCount} {result.cueCount === 1 ? "cue" : "cues"} converted.{result.overlaps ? " " + result.overlaps + " cues overlap an earlier cue." : ""}</p>
      {result.warnings.map(warning => <p key={warning}>{warning}</p>)}
      <section className="studio-stack" aria-label="Cue timing editor">
        <h2 ref={previewTitle} tabIndex={-1}>Preview and edit a cue</h2>
        <div className="visual-row">
          <button className="button button-outline" type="button" onClick={()=>goToCue(selectedCue-1)} disabled={selectedCue===1}>Previous cue</button>
          <span role="status">Cue {selectedCue} of {result.cueCount}</span>
          <button className="button button-outline" type="button" onClick={()=>goToCue(selectedCue+1)} disabled={selectedCue===result.cueCount}>Next cue</button>
        </div>
        {result.cueCount>2&&<div className="visual-row">
          <label className="field grow">Jump to cue<input value={cueField} inputMode="numeric" onChange={event=>setCueField(event.target.value)}/></label>
          <button className="button button-outline" type="button" onClick={()=>goToCue(Number(cueField))} disabled={!/^\d+$/.test(cueField)||Number(cueField)<1||Number(cueField)>result.cueCount}>Go to cue</button>
        </div>}
        <CuePreview key={selectedCue+":"+result.cues[selectedCue-1].start+":"+result.cues[selectedCue-1].end}
          cue={result.cues[selectedCue-1]} edited={Boolean(cueTimes[selectedCue])}
          onApply={(start,end)=>changeCue({...cueTimes,[selectedCue]:{start,end}})}
          onReset={()=>{const next={...cueTimes};delete next[selectedCue];changeCue(next);}}/>
      </section>
      <section className="studio-stack" aria-label="Caption quality review">
        <h2>Caption quality review</h2>
        <p>Review flags are suggestions, not a language-specific grading standard. Speed uses {result.quality.countUnit} per second, excluding spaces and common cue markup. Short cues under 800 ms and captions over two lines are flagged.</p>
        {result.quality.total ? <>
          <p>{result.quality.total} {result.quality.total===1?"cue needs":"cues need"} review. {result.overlaps} overlap · {result.quality.fast} fast · {result.quality.short} short · {result.quality.tooManyLines} over two lines.</p>
          {result.quality.total > result.quality.rows.length && <p>Showing the first {result.quality.rows.length} flagged cues.</p>}
          <ol className="studio-stack">{result.quality.rows.map(row=><li key={row.cue}><button type="button" className="button button-outline" onClick={()=>{goToCue(row.cue);previewTitle.current?.focus();}}>Inspect cue {row.cue}</button> at <span>{row.at}</span>: {row.issues.join(" · ")}</li>)}</ol>
          <div><button type="button" className="button button-outline" onClick={()=>save(filename+"-caption-review.csv",new Blob([result.qaCsv],{type:"text/csv;charset=utf-8"}))}>Download full QA CSV</button></div>
        </> : <p>No cues tripped these review checks.</p>}
      </section>
      <label className="field">Converted subtitles<textarea rows={9} value={result.text} readOnly spellCheck={false}/></label>
      <button className="button button-outline" type="button" onClick={download}>Download {format.toUpperCase()}</button>
    </>}
  </form>;
}
