import type {Format, Tool} from "./catalog";

type FormatSpec = {label: string; accept: string; browserDependent?: true};
const formatSpecs = {
  PDF: {label:"PDF", accept:".pdf"},
  JPEG: {label:"JPEG (JPG)", accept:".jpg,.jpeg"},
  PNG: {label:"PNG", accept:".png"},
  WebP: {label:"WebP", accept:".webp"},
  JSON: {label:"JSON", accept:".json"},
  CSV: {label:"CSV (comma-delimited)", accept:".csv"},
  TEXT: {label:"UTF-8 text (TXT, MD, LOG, JSONL, YAML, YML)", accept:".txt,.md,.log,.jsonl,.yaml,.yml"},
  HTML: {label:"HTML (HTM)", accept:".html,.htm"},
  XLSX: {label:"Excel (XLSX)", accept:".xlsx"},
  DOCX: {label:"Word (DOCX)", accept:".docx"},
  ZIP: {label:"ZIP", accept:".zip"},
  SRT: {label:"SRT", accept:".srt"},
  VTT: {label:"VTT", accept:".vtt"},
  AUDIO: {label:"MP3, WAV, M4A, AAC, FLAC, Ogg audio, WebM audio", accept:".mp3,.wav,.wave,.m4a,.aac,.flac,.ogg,.oga,.opus,.weba,audio/*", browserDependent:true},
  VIDEO: {label:"MP4, WebM, Ogg video, QuickTime MOV", accept:".mp4,.m4v,.mov,.webm,.ogv,.ogg,video/*", browserDependent:true},
} satisfies Record<Format, FormatSpec>;

// This is shared with byte validation: accepting a suffix in the picker does
// not bypass inspection or make an unsupported delimiter usable.
export const regionalCsvTools: ReadonlySet<string> = new Set(["csv-append","csv-split","csv-delimiters","sales-analysis","lead-follow-up"]);
const regionalCsv = {label:"CSV (comma or semicolon), TSV, PSV", accept:".csv,.tsv,.psv"};

export function toolFileFormatSpec(tool:Tool): {accept?: string; label: string; browserDependent: boolean} {
  const formats: Format[] = tool.formats ?? (tool.id === "zip-extract" ? ["ZIP"] :
    tool.studio === "media" ? [tool.id === "video-frame" ? "VIDEO" : "AUDIO"] : []);
  const specs: FormatSpec[] = formats.map(format => format === "CSV" && regionalCsvTools.has(tool.id) ? regionalCsv : formatSpecs[format]);
  return {
    accept: specs.length ? [...new Set(specs.flatMap(spec => spec.accept.split(",")))].join(",") : undefined,
    label: specs.length ? specs.map(spec => spec.label).join(", ") : tool.input === "file" ? "Any file format" : tool.input === "text" ? "Text" : "Options",
    browserDependent: specs.some(spec => spec.browserDependent),
  };
}

// Some studios have a separate importer with its own stricter schema or limits.
const studioInputs: Partial<Record<string, string>> = {
  "invoice-maker": "Manual entry or a Noxtez invoice draft (.json)",
  "invoice-batch-review": "Comma-delimited CSV or paste; PDF, JPEG (JPG), or PNG for invoice scanning",
  "csv-reconciliation": "Two comma-delimited CSV files",
  "csv-schema": "Comma-delimited CSV or pasted CSV",
  "prompt-output-eval": "JSON test cases or pasted JSON",
  "recall-practice": "TSV, UTF-8 TXT, or a Noxtez JSON deck",
  "ai-usage-log": "CSV, TSV, JSON, or JSON Lines (.jsonl, .ndjson)",
  "pdf-logo": "PDF document; JPEG (JPG), PNG, or WebP overlay",
  "pdf-editor": "PDF document; JPEG (JPG), PNG, or WebP image overlay",
};
export function toolInputDescription(tool: Tool) {
  const spec = toolFileFormatSpec(tool);
  return studioInputs[tool.id] ?? (spec.accept || tool.input === "file" || tool.formats
    ? spec.label + (spec.browserDependent ? " (browser codec support varies)" : "")
    : tool.input === "text" ? "Pasted or typed text" : "On-screen controls");
}
