export type SubtitleFormat = "srt" | "vtt";
type Cue = { start: number; end: number; text: string; id?: string; settings?: string };
const MAX_CHARS = 1_000_000;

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

export function convertSubtitles(source: string, output: SubtitleFormat, offset = 0) {
  if (source.length > MAX_CHARS) throw new Error("Use subtitles of up to 1 million characters.");
  if (!Number.isSafeInteger(offset)) throw new Error("Enter a whole number of milliseconds.");
  const lines = source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
  if (lines[0]?.startsWith("WEBVTT") && !/^WEBVTT(?:[ \t][^\n]*)?$/.test(lines[0]))
    throw new Error("Invalid WebVTT header.");
  const input: SubtitleFormat = /^WEBVTT(?:[ \t]|$)/.test(lines[0]) ? "vtt" : "srt";
  const vttExtras: string[] = [];
  if (input === "vtt") {
    const header = lines.shift()!;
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
    const hasId = !entries[0].includes("-->");
    const id = hasId ? entries.shift() : undefined;
    if (input === "srt" && (!id || !/^\d+$/.test(id.trim())))
      throw new Error("Cue " + number + ": expected a numeric SRT cue number.");
    const time = /^(\S+)[ \t]+-->[ \t]+(\S+)(?:[ \t]+(\S.*))?[ \t]*$/.exec(entries.shift()?.trim() ?? "");
    if (!time || (input === "srt" && time[3])) throw new Error("Cue " + number + ": invalid timing line.");
    let start: number, end: number;
    try {
      start = milliseconds(time[1], input) + offset;
      end = milliseconds(time[2], input) + offset;
    } catch (err) {
      throw new Error("Cue " + number + ": " + (err as Error).message);
    }
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)) throw new Error("Cue " + number + ": shifted timestamp is too large.");
    if (start < 0) throw new Error("Cue " + number + ": offset places the start before 00:00:00.");
    if (end <= start) throw new Error("Cue " + number + ": end must follow start.");
    if (cues.length && start < cues[cues.length - 1].start)
      throw new Error("Cue " + number + ": start times must be in order.");
    if (!entries.some(line => line.trim())) throw new Error("Cue " + number + ": subtitle text is missing.");
    if (entries.some(line => line.includes("-->"))) throw new Error("Cue " + number + ": unexpected timing arrow in subtitle text (check blank lines).");
    if (entries.some(line => /<(?:(?:\d{2,}:)?\d{2}:\d{2}\.\d{3})>/.test(line)))
      throw new Error("Cue " + number + ": inline WebVTT timestamps are not supported.");
    if (output === "srt" && (time[3] || (id && !/^\d+$/.test(id)))) lostVtt = true;
    cues.push({ start, end, text: entries.join("\n"), id, settings: time[3] });
  }
  if (!cues.length) throw new Error("No subtitle cues were found.");
  let maxEnd = 0;
  let overlaps = 0;
  const blocks = cues.map(({start,end,text,id,settings}, index) => {
    if (start < maxEnd) overlaps++;
    maxEnd = Math.max(maxEnd, end);
    const label = output === "srt" ? String(index + 1) : id;
    return (label ? label + "\n" : "") + stamp(start, output) + " --> " + stamp(end, output) +
      (output === "vtt" && settings ? " " + settings : "") + "\n" + text;
  });
  return {
    text: (output === "vtt" ? "WEBVTT\n\n" : "") + [...vttExtras, ...blocks].join("\n\n") + "\n",
    cueCount: cues.length,
    overlaps,
    warnings: lostVtt ? ["WebVTT cue IDs, positioning, styles, regions or comments may be omitted from SRT. Subtitle text is kept as written."] : [],
  };
}
