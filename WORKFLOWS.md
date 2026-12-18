# Noxtez workflow tools

These tools run in the browser. They do not connect to a business account, call a model, place a call, send a message, book an appointment, or submit any result.

| Tool | What works | Important boundary |
| --- | --- | --- |
| Invoice Maker (`/tools/invoice-maker`) | Create detailed invoices with customer IDs, addresses, references, tax and discount breakdowns, and up to 50 items. Export a PDF or JSON, or print the selectable text view. | Rates are supplied by the user; no compliance certificate or tax filing. Direct PDF is image-based; browser printing and PDF rendering use the device’s fonts. |
| Invoice Batch Review (`/tools/invoice-batch-review`) | Read draft fields from English invoice PDFs, JPEGs and PNGs, then verify rows, review exceptions and export validated CSV. | Check each draft against the source. Not an accounting integration; never sends or pays an invoice. |
| Regional Voice Preview (`/tools/regional-voice`) | Play scripts and editable examples in Telugu, Kannada, Hindi or Tamil with locally installed speech voices. | Availability depends on the browser and the device. Voices reported as remote are not used. No call, transcription, translation, or audio export. |
| Résumé Keyword Evidence (`/tools/resume-keyword-evidence`) | See literal phrases that appear in a résumé and job description, with excerpts. | Not an ability score, ATS simulation, or hiring prediction. |
| Interview Practice (`/tools/interview-practice`) | Select example interview questions, time answers and write STAR notes. | Does not record, grade, generate exam curricula, or attest to qualifications. |
| Prompt Output Eval (`/tools/prompt-output-eval`) | Compare two sets of pre-generated outputs using explicit rules and estimate costs from supplied token counts and rates. | Does not call, profile or monitor a live model. |
| Subtitle Studio (`/tools/subtitle-studio`) | Convert SRT/WebVTT, correct drift with two sync points, edit one cue’s timing, and download a full QA report. | Edits existing subtitles only; does not clip video, transcribe or translate it. |
| Sales Trend Analyzer (`/tools/sales-analysis`) | Compare adjacent sales periods from XLSX or delimited Shopify and Tally exports. See paired daily values and export the full CSV. | Requires confirmation of dates, amounts and currency. Reports observed contributions, not speculative causes. |
| Lead Follow-up Planner (`/tools/lead-follow-up`) | Search and edit a CSV queue, reschedule follow-ups, and download CSV or generic calendar reminders. | Calendar import is manual; no lead data is included in calendar reminders. No sending, calls, or booking. |
| AI Usage Log Analyzer (`/tools/ai-usage-log`) | Filter imported AI logs by UTC date, model or status. See measured percentiles, coverage and recorded cost, then export CSV or JSON. | No live monitoring or model API. Coverage is shown for missing measurements. |
| Recall Practice (`/tools/recall-practice`) | Import and export authored decks, study with immediate or delayed feedback and retry misses. Keeping a deck in the browser is opt-in. | Grades against supplied answers rather than judging meaning or writing exam content. |
| Regional Text Inspector (`/tools/regional-text`) | Locate hidden formatting and review Unicode writing scripts and NFC normalization. | Does not detect language or translate, and never automatically removes joiners. |
| Video Clipper (`/tools/video-clip`) | Trim up to 30 seconds of playable video to WebM on supported browsers. | Approximate cut points; re-encoding runs in real time while the tab stays visible. |

Work that would require a separate setup includes supervised outbound reminders, booking and support integrations, live model monitoring, regional transcription and translation, exam-specific tutoring, and AI-generated creator metadata. Design business actions for explicit confirmation and test with synthetic data before enabling live accounts.
