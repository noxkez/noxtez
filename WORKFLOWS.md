# Noxtez workflow tools

These tools run in the browser. They do not connect to a business account, call a model, place a call, send a message, book an appointment, or submit any result.

| Tool | What works | Important boundary |
| --- | --- | --- |
| Invoice Batch Review (`/tools/invoice-batch-review`) | Read draft fields from English invoice PDFs, JPEGs and PNGs, then verify rows, review exceptions and export validated CSV. | Check each draft against the source. Not an accounting integration; never sends or pays an invoice. |
| Regional Voice Preview (`/tools/regional-voice`) | Play scripts and editable examples in Telugu, Kannada, Hindi or Tamil with locally installed speech voices. | Availability depends on the browser and the device. Voices reported as remote are not used. No call, transcription, translation, or audio export. |
| Résumé Keyword Evidence (`/tools/resume-keyword-evidence`) | See literal phrases that appear in a résumé and job description, with excerpts. | Not an ability score, ATS simulation, or hiring prediction. |
| Interview Practice (`/tools/interview-practice`) | Select example interview questions, time answers and write STAR notes. | Does not record, grade, generate exam curricula, or attest to qualifications. |
| Prompt Output Eval (`/tools/prompt-output-eval`) | Compare two sets of pre-generated outputs using explicit rules and estimate costs from supplied token counts and rates. | Does not call, profile or monitor a live model. |
| Subtitle Studio (`/tools/subtitle-studio`) | Convert and shift SRT/WebVTT captions and flag speed, line and timing problems. | Edits existing subtitles only; does not clip video, transcribe or translate it. |
| Sales Trend Analyzer (`/tools/sales-analysis`) | Compare sales for adjacent date ranges from XLSX or delimited exports, including supported Shopify and Tally exports. | Requires confirmation of dates, amounts and currency. Reports observed contributions, not speculative causes. |
| Lead Follow-up Planner (`/tools/lead-follow-up`) | Review a CSV queue, filter due follow-ups and download CSV or a generic calendar file. | Calendar import is manual; no lead data is included in calendar reminders. No sending, calls, or booking. |
| AI Usage Log Analyzer (`/tools/ai-usage-log`) | Compare imported AI request logs, with exact token totals, latency, failure, and recorded USD cost summaries. | No live monitoring or model API. Coverage is shown for missing measurements. |
| Recall Practice (`/tools/recall-practice`) | Import authored flashcards, check answers and retry misses. | Grades against supplied answers rather than judging meaning or writing exam content. |
| Regional Text Inspector (`/tools/regional-text`) | Locate hidden formatting and review Unicode writing scripts and NFC normalization. | Does not detect language or translate, and never automatically removes joiners. |
| Video Clipper (`/tools/video-clip`) | Trim up to 30 seconds of playable video to WebM on supported browsers. | Approximate cut points; re-encoding runs in real time while the tab stays visible. |

Work that would require a separate setup includes supervised outbound reminders, booking and support integrations, live model monitoring, regional transcription and translation, exam-specific tutoring, and AI-generated creator metadata. Design business actions for explicit confirmation and test with synthetic data before enabling live accounts.
