# Noxtez workflow tools

These tools run in the browser. They do not connect to a business account, call a model, place a call, send a message, book an appointment, or submit any result.

| Tool | What works | Important boundary |
| --- | --- | --- |
| Invoice Batch Review (`/tools/invoice-batch-review`) | Validate invoice CSVs, review duplicates and errors, and export validated rows and an exception report. | Not OCR or an accounting integration; never sends or pays an invoice. |
| Regional Voice Preview (`/tools/regional-voice`) | Play scripts and editable examples in Telugu, Kannada, Hindi or Tamil with locally installed speech voices. | Availability depends on the browser and the device. Voices reported as remote are not used. No call, transcription, translation, or audio export. |
| Résumé Keyword Evidence (`/tools/resume-keyword-evidence`) | See literal phrases that appear in a résumé and job description, with excerpts. | Not an ability score, ATS simulation, or hiring prediction. |
| Interview Practice (`/tools/interview-practice`) | Select example interview questions, time answers and write STAR notes. | Does not record, grade, generate exam curricula, or attest to qualifications. |
| Prompt Output Eval (`/tools/prompt-output-eval`) | Compare two sets of pre-generated outputs using explicit rules and estimate costs from supplied token counts and rates. | Does not call, profile or monitor a live model. |
| Subtitle Studio (`/tools/subtitle-studio`) | Convert and shift SRT/WebVTT captions and flag speed, line and timing problems. | Edits existing subtitles only; does not clip video, transcribe or translate it. |
| Sales Trend Analyzer (`/tools/sales-analysis`) | Compare sales for adjacent date ranges from XLSX or delimited exports, including supported Shopify and Tally exports. | Requires confirmation of dates, amounts and currency. Reports observed contributions, not speculative causes. |

Work that would require a separate setup includes supervised outbound reminders, booking and support integrations, live model monitoring, regional transcription and translation, exam-specific tutoring, and AI-generated creator metadata. Design business actions for explicit confirmation and test with synthetic data before enabling live accounts.
