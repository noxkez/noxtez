export type SubtitleFormat = "srt" | "vtt";
type Cue = { start: number; end: number; text: string; id?: string; settings?: string };
type TimePair = {start:number;end:number};
export type SubtitleAnchors = {sourceStart:number;sourceEnd:number;targetStart:number;targetEnd:number};
export type SubtitleTimingOptions = {anchors?:SubtitleAnchors; cueTimes?:Record<number,TimePair>};
const MAX_CHARS = 1_000_000;
const MAX_QA_ROWS = 100;
const MAX_CUES = 20_000;
const readingSegmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
const readabilityText = (line: string) => line
  .replace(/<\/?(?:b|i|u|c|v|lang|ruby|rt)(?:[^<>])*?>/giu, "")
  .replace(/&(?:amp|lt|gt|lrm|rlm|nbsp|quot|apos|#\d+|#x[\da-f]+);/giu, symbol => /&(lrm|rlm|nbsp);/iu.test(symbol) ? "" : "X")
  .replace(/\s+/gu, "");
function countReadingUnits(text: string) {
  if (!readingSegmenter) return Array.from(text).length;
  let count = 0;
  for (const _ of readingSegmenter.segment(text)) count++;
  return count;
}

function milliseconds(value: string, format: SubtitleFormat) {
  const match = format === "srt"
    ? /^(\d{2,}):([0-5]\d):([0-5]\d),(\d{3})$/.exec(value)
    : /^(?:(\d{2,}):)?([0-5]\d):([0-5]\d)\.(\d{3})$/.exec(value);
  if (!match) throw new Error("Invalid timestamp: " + value);
  const result = ((Number(match[1] || 0) * 60 + Number(match[2])) * 60 + Number(match[3])) * 1000 + Number(match[4]);
  if (!Number.isSafeInteger(result)) throw new Error("Timestamp is too large.");
  return result;
}

function stamp(ms: number, format: SubtitleFormat) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return pad(Math.floor(ms / 3600000)) + ":" +
    pad(Math.floor(ms / 60000) % 60) + ":" + pad(Math.floor(ms / 1000) % 60) +
    (format === "srt" ? "," : ".") + String(ms % 1000).padStart(3, "0");
}

export function parseSubtitleEditTime(value:string) {
  return milliseconds(value.trim().replace(",","."),"vtt");
}
export function formatSubtitleEditTime(value:number) { return stamp(value,"vtt"); }

function anchorMap(anchors:SubtitleAnchors) {
  const {sourceStart,sourceEnd,targetStart,targetEnd}=anchors;
  if([sourceStart,sourceEnd,targetStart,targetEnd].some(n=>!Number.isSafeInteger(n)||n<0))throw new Error("Enter four valid anchor timestamps.");
  if(sourceEnd<=sourceStart||targetEnd<=targetStart)throw new Error("In both pairs, the second anchor must be later than the first.");
  const input=BigInt(sourceEnd)-BigInt(sourceStart);
  const output=BigInt(targetEnd)-BigInt(targetStart);
  return (time:number)=>{
    // Do not let floating-point rounding move a cue outside the user's times.
    const numerator=BigInt(targetStart)*input+(BigInt(time)-BigInt(sourceStart))*output;
    if(numerator<0n)throw new Error("Retiming places a timestamp before 00:00:00. Try later target anchors.");
    const value=(2n*numerator+input)/(2n*input);
    if(value>BigInt(Number.MAX_SAFE_INTEGER))throw new Error("Retimed timestamp is too large.");
    return Number(value);
  };
}

export function convertSubtitles(source: string, output: SubtitleFormat, offset = 0, readingLimit = 20, options:SubtitleTimingOptions = {}) {
  if (source.length > MAX_CHARS) throw new Error("Use subtitles of up to 1 million characters.");
  if (!Number.isSafeInteger(offset)) throw new Error("Enter a whole number of milliseconds.");
  if (!Number.isSafeInteger(readingLimit) || readingLimit < 1 || readingLimit > 100) throw new Error("Choose a reading-speed limit from 1 to 100.");
  if(options.anchors&&offset!==0)throw new Error("Choose either a fixed offset or two-point retiming.");
  const retime=options.anchors?anchorMap(options.anchors):undefined;
  const lines = source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
  if (lines[0]?.startsWith("WEBVTT") && !/^WEBVTT(?:[ \t][^\n]*)?$/.test(lines[0]))
    throw new Error("Invalid WebVTT header.");
  const input: SubtitleFormat = /^WEBVTT(?:[ \t]|$)/.test(lines[0]) ? "vtt" : "srt";
  const vttExtras: string[] = [];
  let vttHeader = "WEBVTT";
  if (input === "vtt") {
    const header = lines.shift()!;
    vttHeader = header;
    if (header.includes("-->")) throw new Error("Invalid WebVTT header.");
    if (lines.length && !/^[ \t]*$/.test(lines[0]))
      throw new Error("Add a blank line after the WebVTT header. Extended header metadata is not supported.");
  }
  const groups = lines.join("\n").split(/\n(?:[ \t]*\n)+/);
  const cues: Cue[] = [];
  let lostVtt = false;
  for (const group of groups) {
    if (!group.trim()) continue;
    const entries = group.replace(/^\n+|\n+$/g, "").split("\n");
    if (input === "vtt" && /^(?:NOTE(?:[ \t]|$)|STYLE$|REGION$)/.test(entries[0])) {
      if (output === "vtt") {
        if (/^(STYLE|REGION)$/.test(entries[0]) && cues.length)
          throw new Error("WebVTT style and region blocks must appear before cues.");
        vttExtras.push(entries.join("\n"));
      } else { lostVtt = true; }
      continue;
    }
    const number = cues.length + 1;
    if (number > MAX_CUES) throw new Error("Use up to "+MAX_CUES.toLocaleString()+" subtitle cues.");
    const hasId = !entries[0].includes("-->");
    const id = hasId ? entries.shift() : undefined;
    if (input === "srt" && (!id || !/^\d+$/.test(id.trim())))
      throw new Error("Cue " + number + ": expected a numeric SRT cue number.");
    const time = /^(\S+)[ \t]+-->[ \t]+(\S+)(?:[ \t]+(\S.*))?[ \t]*$/.exec(entries.shift()?.trim() ?? "");
    if (!time || (input === "srt" && time[3])) throw new Error("Cue " + number + ": invalid timing line.");
    let start: number, end: number;
    try {
      const originalStart=milliseconds(time[1],input),originalEnd=milliseconds(time[2],input);
      if(originalEnd<=originalStart)throw new Error("end must follow start.");
      start=retime?retime(originalStart):originalStart+offset;
      end=retime?retime(originalEnd):originalEnd+offset;
      // Cue overrides are expressed in the final (shifted or retimed) timeline.
      const edited=options.cueTimes?.[number];
      if(edited){start=edited.start;end=edited.end;}
    } catch (err) {
      throw new Error("Cue " + number + ": " + (err as Error).message);
    }
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)) throw new Error("Cue " + number + ": shifted timestamp is too large.");
    if (start < 0) throw new Error("Cue " + number + ": offset places the start before 00:00:00.");
    if (end <= start) throw new Error("Cue " + number + ": end must follow start after timing changes.");
    if (cues.length && start < cues[cues.length - 1].start)
      throw new Error("Cue " + number + ": start times must be in order.");
    if (!entries.some(line => line.trim())) throw new Error("Cue " + number + ": subtitle text is missing.");
    if (entries.some(line => line.length > 2_000)) throw new Error("Cue " + number + ": use lines of up to 2,000 characters.");
    if (entries.some(line => line.includes("-->"))) throw new Error("Cue " + number + ": unexpected timing arrow in subtitle text (check blank lines).");
    if (entries.some(line => /<(?:(?:\d{2,}:)?\d{2}:\d{2}\.\d{3})>/.test(line)))
      throw new Error("Cue " + number + ": inline WebVTT timestamps are not supported.");
    if (output === "srt" && (time[3] || (id && !/^\d+$/.test(id)))) lostVtt = true;
    cues.push({ start, end, text: entries.join("\n"), id, settings: time[3] });
  }
  if (!cues.length) throw new Error("No subtitle cues were found.");
  let maxEnd = 0;
  let overlaps = 0;
  const qaCsvRows = ["Cue,Start,End,Duration (ms),Issues"];
  const quality = {fast:0,short:0,tooManyLines:0, total:0, countUnit:readingSegmenter ? "character clusters" : "Unicode code points (approximate)", rows:[] as {cue:number;at:string;issues:string[]}[]};
  const blocks = cues.map(({start,end,text,id,settings}, index) => {
    const issues:string[] = [];
    if (start < maxEnd) { overlaps++; issues.push("Overlaps an earlier cue"); }
    maxEnd = Math.max(maxEnd, end);
    const duration = end - start;
    const lines = text.split("\n");
    if (duration < 800) { quality.short++; issues.push("Short cue: "+duration+" ms"); }
    if (lines.length > 2) { quality.tooManyLines++; issues.push(lines.length+" lines"); }
    const speed = lines.reduce((count,line)=>count + countReadingUnits(readabilityText(line)),0) * 1000 / duration;
    if (speed > readingLimit) { quality.fast++; issues.push("Fast: "+speed.toFixed(1)+" per second"); }
    if (issues.length) {
      quality.total++;
      const at=stamp(start,"vtt"),until=stamp(end,"vtt");
      if (quality.rows.length < MAX_QA_ROWS) quality.rows.push({cue:index+1,at:stamp(start,output),issues});
      qaCsvRows.push([String(index+1),at,until,String(duration),'"'+issues.join("; ").replace(/"/g,'""')+'"'].join(","));
    }
    const label = output === "srt" ? String(index + 1) : id;
    return (label ? label + "\n" : "") + stamp(start, output) + " --> " + stamp(end, output) +
      (output === "vtt" && settings ? " " + settings : "") + "\n" + text;
  });
  return {
    text: (output === "vtt" ? vttHeader + "\n\n" : "") + [...vttExtras, ...blocks].join("\n\n") + "\n",
    cueCount: cues.length,
    overlaps,
    quality,
    qaCsv:"\uFEFF"+qaCsvRows.join("\r\n")+"\r\n",
    cues:cues.map(({start,end,text})=>({start,end,text})),
    warnings: lostVtt ? ["WebVTT cue IDs, positioning, styles, regions or comments may be omitted from SRT. Subtitle text is kept as written."] : [],
  };
}
