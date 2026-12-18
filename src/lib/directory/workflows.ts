import type {Definition} from "../catalog";

export const workflowTools:Definition[]=[
  {id:"regional-voice",title:"Regional Voice Preview",category:"media",icon:"media",studio:"regional-voice",
    description:"Preview business scripts in Telugu, Kannada, Hindi and Tamil using installed speech voices.",
    keywords:"Telugu Kannada Hindi Tamil text to speech TTS local voice regional multilingual customer appointment reminder text read",
    guide:"Choose a language, paste a short script or load an example, and play it using a compatible voice already installed on your device. No audio export, translation, or calls. Remote voices aren’t used.",
    output:"On-device voice playback"},
  { id:"resume-keyword-evidence", title:"Résumé Keyword Evidence", category:"general", icon:"file", description:"Compare specific job-description phrases against your résumé with visible line-by-line evidence.", keywords:"resume cv job description keywords skills evidence application career placement ats literal match gap", guide:"Paste your job description and résumé as text, then enter the phrases you want to check. Use a vertical bar between alternatives. Missing wording does not measure ability or predict hiring.", studio:"career", output:"Text evidence" },
  { id:"interview-practice", title:"Interview Practice", category:"general", icon:"text", description:"Rehearse behavioral, early-career, and analytics interviews with prompts, a timer, and STAR notes.", keywords:"mock interview practice placement behavioral early career data analyst star preparation questions rehearse", guide:"Choose a track and prompt. Time a spoken rehearsal, then write Situation, Task, Action and Result notes on this device. There is no automatic grading or recording.", studio:"career", output:"Practice notes" },
  {id:"invoice-batch-review",title:"Invoice Batch Review",category:"business",description:"Find invoice-register errors and duplicate IDs before importing or processing a batch.",keywords:"invoice review batch validation dedup spreadsheet invoice register check payable exceptions",guide:"Open a UTF-8 CSV up to 1 MB or paste data. Review the exception queue, correct rows and run the review again, or download only the validated records. No files leave this browser.",input:"file",studio:"invoice-review",formats:["CSV"],output:"Ready invoices and exceptions (CSV)",maxInputBytes:1_000_000},
  {id:"subtitle-studio",title:"Subtitle Studio",category:"media",icon:"media",studio:"subtitle-studio",formats:["SRT","VTT"],maxInputBytes:1_000_000,
    description:"Convert and retime subtitles. Check readability, overlaps and fast cues.",
    keywords:"srt webvtt vtt captions subtitles shift delay convert quality check reading speed creator",
    guide:"Open or paste an SRT or WebVTT file, set a time offset, and review timing and readability flags before exporting. This works with existing captions; it does not transcribe or translate.",output:"SRT / WebVTT"},
  { id:"prompt-output-eval", title:"Prompt Output Eval", category:"developer", description:"Compare pre-generated model outputs against test cases and estimate token costs using your own rates.", keywords:"ai model llm prompt eval evaluation compare benchmark baseline candidate token cost tracking json assertions test", guide:"Paste or open a UTF-8 JSON array with a rule and two pre-generated responses per case. Compare the passes and regressions. Optionally enter your price per million input and output tokens, then download the report.", studio:"prompt-output-eval", output:"JSON report" },
  {id:"sales-analysis",title:"Sales Trend Analyzer",category:"data",icon:"chart",studio:"sales-analysis",input:"file",formats:["CSV","XLSX"],maxInputBytes:8_000_000,
   description:"Compare sales across two periods and see which groups drove the observed change.",
   keywords:"Shopify sales orders Tally voucher Excel spreadsheet revenue week drop period report compare business analytics dashboard",
   guide:"Import an Excel workbook or delimited table, confirm date and amount columns, then select a comparison period. A Shopify Orders export and a mapped Tally export have dedicated safeguards. The analysis describes what changed in the supplied data, not why customers behaved differently.",
   output:"Sales breakdown and findings"},
];
