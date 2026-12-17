"use client";
import {useEffect, useRef, useState} from "react";
import {convertSubtitles, type SubtitleFormat} from "@/engine/subtitles";

export default function SubtitleStudio() {
  const [source, setSource] = useState("");
  const [format, setFormat] = useState<SubtitleFormat>("vtt");
  const [offset, setOffset] = useState("0");
  const [result, setResult] = useState<ReturnType<typeof convertSubtitles>>();
  const [error, setError] = useState("");
  const [filename, setFilename] = useState("subtitles");
  const revision = useRef(0);
  const [ready, setReady] = useState(false);
  useEffect(() => { setReady(true); }, []);

  function clearResult() {
    setResult(undefined); setError("");
  }
  async function importFile(file?: File) {
    if (!file) return;
    const request = ++revision.current;
    clearResult();
    try {
      if (file.size > 4_000_000) throw new Error("Choose a UTF-8 subtitle file of up to 4 MB.");
      if (!/\.(srt|vtt)$/i.test(file.name)) throw new Error("Choose an SRT or WebVTT file.");
      const content = new TextDecoder("utf-8", {fatal:true}).decode(await file.arrayBuffer());
      if (request !== revision.current) return;
      if (content.length > 1_000_000) throw new Error("Use subtitles of up to 1 million characters.");
      setSource(content);
      setFilename(file.name.replace(/\.[^.]+$/, ""));
      setFormat(/\.vtt$/i.test(file.name) ? "srt" : "vtt");
      clearResult();
    } catch (problem) {
      if (request === revision.current) setError(problem instanceof TypeError
        ? "This file is not UTF-8. Save it as UTF-8 and try again."
        : (problem as Error).message);
    }
  }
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
      if (offset.trim() && !/^[+-]?\d+$/.test(offset.trim())) throw new Error("Enter a whole number of milliseconds.");
      setResult(convertSubtitles(source, format, Number(offset)));
    } catch (problem) { setError((problem as Error).message); }
  }}>
    <p>Open a UTF-8 subtitle file or paste its contents. Conversion runs in this tab.</p>
    <label className="field">Subtitle file (.srt or .vtt)
      <input type="file" disabled={!ready} accept=".srt,.vtt,application/x-subrip,text/vtt" onChange={event => {
        void importFile(event.currentTarget.files?.[0]); event.currentTarget.value = "";
      }}/>
    </label>
    <label className="field">Subtitle text
      <textarea rows={9} disabled={!ready} maxLength={1000000} value={source} onChange={event => {
        ++revision.current; setSource(event.target.value); setFilename("subtitles"); clearResult();
      }} spellCheck={false} placeholder="Paste SRT or WebVTT subtitles"/>
    </label>
    <div className="visual-row">
    <label className="field grow">Output format
      <select disabled={!ready} value={format} onChange={event => {setFormat(event.target.value as SubtitleFormat);clearResult();}}>
        <option value="vtt">WebVTT (.vtt)</option><option value="srt">SubRip (.srt)</option>
      </select>
    </label>
    <label className="field grow">Timing offset (milliseconds)
      <input type="text" disabled={!ready} value={offset} onChange={event => {setOffset(event.target.value);clearResult();}}/>
    </label>
    </div>
    <p>Use a negative offset to shift captions earlier. Styling and positioning may not carry across formats.</p>
    <button className="button button-primary" type="submit" disabled={!ready}>Convert subtitles</button>
    {error && <p className="form-error" role="alert">{error}</p>}
    {result && <>
      <p role="status">{result.cueCount} {result.cueCount === 1 ? "cue" : "cues"} converted.{result.overlaps ? " " + result.overlaps + " cues overlap an earlier cue." : ""}</p>
      {result.warnings.map(warning => <p key={warning}>{warning}</p>)}
      <label className="field">Converted subtitles<textarea rows={9} value={result.text} readOnly spellCheck={false}/></label>
      <button className="button button-outline" type="button" onClick={download}>Download {format.toUpperCase()}</button>
    </>}
  </form>;
}
