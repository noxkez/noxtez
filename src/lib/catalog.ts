import {toolFileFormatSpec} from "./file-format-spec";
import {workflowTools} from "./directory/workflows";
import {videoTools} from "./directory/video";
import { studioTools } from "./directory/studio";
import { daily,documents } from "./directory/daily";
import { calculatorTools } from "./directory/calculators";
import { operationTools } from "./operations";
export const categories = [
  { id: "pdf", name: "PDF & Documents", short: "PDF", icon: "file", color: "rose", description: "Bring order to your documents." },
  { id: "image", name: "Images & Design", short: "Images", icon: "image", color: "violet", description: "Resize, convert and prepare visuals." },
  { id:"design",name:"Design & Colors",short:"Design",icon:"palette",color:"peach",description:"Pick colors and style a design visually." },
  { id:"media",name:"Audio & Video",short:"Media",icon:"media",color:"mint",description:"Edit audio and capture stills privately." },
  { id: "developer", name: "Developer & Code", short: "Developer", icon: "code", color: "blue", description: "Format, inspect and convert code." },
  { id: "data", name: "Data & Spreadsheets", short: "Data", icon: "table", color: "green", description: "Clean up and transform tabular data." },
  { id: "text", name: "Text & Writing", short: "Text", icon: "text", color: "amber", description: "Edit and analyze plain text." },
  { id: "security", name: "Security & Privacy", short: "Security", icon: "lock", color: "mint", description: "Generate secrets and verify files." },
  { id: "business", name: "Business & Finance", short: "Business", icon: "chart", color: "peach", description: "Calculate with transparent inputs." },
  { id: "general", name: "General Utilities", short: "General", icon: "grid", color: "blue", description: "Simple tools for everyday tasks." },
  {id:"calendar",name:"Date & Time",short:"Dates",icon:"calendar",color:"green",description:"Work with dates, durations and schedules."},
  {id:"units",name:"Unit Converters",short:"Units",icon:"ruler",color:"amber",description:"Convert everyday and technical measurements."},
  {id:"validation",name:"Format Checkers",short:"Checkers",icon:"check",color:"mint",description:"Check common formats on your device."},
  {id:"math",name:"Math & Engineering",short:"Math",icon:"math",color:"violet",description:"Solve equations and calculate with matrices."},
  {id:"statistics",name:"Statistics",short:"Statistics",icon:"stats",color:"blue",description:"Explore samples and distributions."},
  {id:"maps",name:"Maps & GeoJSON",short:"Maps",icon:"map",color:"green",description:"Measure and transform geographic data."},
  {id:"barcodes",name:"Barcodes",short:"Barcodes",icon:"barcode",color:"rose",description:"Create labels in print-ready vector formats."},
] as const;
export type CategoryId = typeof categories[number]["id"];
const pinnedCategoryIds = ["business","developer","pdf"] as const satisfies readonly CategoryId[];
export const navigationCategories = [
  ...pinnedCategoryIds.flatMap(id => categories.find(category => category.id === id) ?? []),
  ...categories.filter(category => !pinnedCategoryIds.some(id => id === category.id)),
];
const navigationRank = new Map(navigationCategories.map((category,index) => [category.id,index]));
export function orderToolsForNavigation<T extends { category:CategoryId }>(list:readonly T[]):T[] {
  return [...list].sort((a,b) => (navigationRank.get(a.category) ?? Number.MAX_SAFE_INTEGER) - (navigationRank.get(b.category) ?? Number.MAX_SAFE_INTEGER));
}
export type InputField = { key: string; label: string; type: "number" | "choice" | "text" | "date" | "json"; default: string; choices?: string[] };
const number = (key: string, label: string, value: string): InputField => ({ key, label, type: "number", default: value });
const choice = (key: string, label: string, choices: string[]): InputField => ({ key, label, type: "choice", choices, default: choices[0] });
const field = (key: string, label: string, value: string): InputField => ({ key, label, type: "text", default: value });
export type Format = "PDF" | "PNG" | "JPEG" | "WebP" | "CSV" | "JSON" | "TEXT" | "HTML" | "XLSX" | "DOCX" | "ZIP" | "AUDIO" | "VIDEO" | "SRT" | "VTT";
export type Definition = {
  id: string; title: string; category: CategoryId; description: string; keywords: string;
  guide: string; studio?:"video-clip"|"video-compress"|"video-inspection"|"video-extract-audio"|"lead-follow-up"|"ai-usage-log"|"recall"|"regional-text"|"sales-analysis"|"prompt-output-eval"|"subtitle-studio"|"invoice-review"|"career"|"office"|"csv-delimiters"|"csv-reshape"|"csv-schema"|"csv-reconciliation"|"colors"|"photo"|"pdf"|"organize"|"files"|"media"|"advanced"|"code"|"life"|"games"; input?: "text" | "file"; formats?: Format[]; output?: string;
  fields?: InputField[]; icon?: string; sample?: string; multiple?: boolean; maxFiles?: number; maxInputBytes?: number; maxInputBatchBytes?: number;
};
const definitions: Definition[] = [
  { id: "pdf-merge", title: "Merge PDF", category: "pdf", icon: "merge", description: "Combine multiple PDF files into one document.", keywords: "join combine append concatenate several four pdfs", guide: "Select at least two PDFs. Use the arrow controls to set their order, then download the combined PDF.", input: "file", formats: ["PDF"], output: "PDF", multiple: true, maxFiles: 12 },
  { id: "json-format", title: "JSON Formatter", category: "developer", icon: "braces", description: "Beautify and validate JSON with readable indentation.", keywords: "pretty print format prettify json lint", guide: "Paste or open a JSON document, choose an indentation size, and run the formatter.", input: "text", formats: ["JSON"], output: "JSON", fields: [choice("spaces", "Indentation", ["2", "4"])], sample: '{"project":"Noxtez","tools":["PDF","JSON","CSV"]}' },
  { id: "image-compress", title: "Image Compressor", category: "image", icon: "compress", description: "Adjust JPEG or WebP quality to reduce image size.", keywords: "compress smaller optimize photo picture jpg png webp batch", guide: "Select up to eight images, choose JPEG or WebP, and set a quality from 1 to 100. Compare the result sizes before downloading. JPEG uses a white background for transparency.", input: "file", formats: ["PNG","JPEG","WebP"], output: "JPEG / WebP", fields: [choice("format","Output format",["WebP","JPEG"]), number("quality","Quality (1–100)","75")], multiple: true, maxFiles: 8 },
  { id: "csv-to-json", title: "CSV to JSON", category: "data", icon: "repeat", description: "Turn your CSV rows into a JSON array of records.", keywords: "convert spreadsheet table csv to json comma separated", guide: "Paste or open a CSV with unique headers. The first row becomes the JSON keys and values remain strings.", input: "text", formats: ["CSV"], output: "JSON", sample: "name,score\nAvery,10\nRiley,8" },
  { id: "word-count", title: "Word Counter", category: "text", icon: "text", description: "Count words, characters, sentences, and reading time.", keywords: "length character paragraph essay word count sentence reading time", guide: "Paste text and run the counter. Reading time uses 200 words per minute. Character counts use Unicode code points.", input: "text", formats: ["TEXT"], sample: "Every good idea starts with a few words." },
  { id: "password", title: "Password Generator", category: "security", icon: "key", description: "Create a random password using browser cryptography.", keywords: "secure random strong credential secret generate password", guide: "Choose a length from 12 to 128. Generate a password, then copy it to your password manager.", fields: [number("length","Length","24"), choice("alphabet","Character set",["Letters, digits & symbols","Letters & digits","Letters only"])] },
  { id: "profit-margin", title: "Profit Margin Calculator", category: "business", icon: "chart", description: "Calculate gross profit, margin, and markup.", keywords: "business profit gross margin markup revenue cost earnings", guide: "Enter revenue and cost in the same currency. Margin uses revenue as its denominator, and markup uses cost. Zero cost yields an undefined markup.", fields: [number("revenue","Revenue","1000"), number("cost","Cost","600")] },
  { id: "qr-code", title: "QR Code Generator", category: "general", icon: "qr", description: "Turn a link or text into a downloadable QR code.", keywords: "qr qrcode barcode scan create link URL", guide: "Enter up to 1,000 UTF-8 bytes of text or a URL. Generate and download a PNG. The code stores the text you enter.", input: "text", output: "PNG", sample: "https://noxtez.com" },
  { id: "pdf-split", title: "Split PDF", category: "pdf", icon: "file", description: "Extract chosen pages or save each page as its own PDF.", keywords: "separate extract page range split pages pdf", guide: "Select a PDF and enter a page list such as 1,3-5. Choose combined or individual output. Blank selects all pages.", input: "file", formats: ["PDF"], output: "PDF", fields: [field("pages","Page selection",""), choice("mode","Output mode",["Combined PDF","Individual files"])] },
  { id: "pdf-rotate", title: "Rotate PDF", category: "pdf", icon: "file", description: "Rotate selected pages in a PDF.", keywords: "turn orientation pdf sideways", guide: "Select a PDF, set the rotation, and enter a page selection such as 2,4-6. Blank selects all pages.", input: "file", formats: ["PDF"], output: "PDF", fields: [field("pages","Page selection",""), choice("angle","Clockwise rotation",["90","180","270"])] },
  { id: "pdf-reorder", title: "Reorder PDF Pages", category: "pdf", icon: "file", description: "Rearrange or omit PDF pages in a specified order.", keywords: "rearrange delete remove move pdf pages", guide: "Enter the pages in the order you want to keep them, such as 3,1,2. Omitted pages are removed.", input: "file", formats: ["PDF"], output: "PDF", fields: [field("pages","Page order","")] },
  { id: "pdf-info", title: "PDF Inspector", category: "pdf", icon: "file", description: "Read PDF page counts and embedded metadata.", keywords: "pdf page counter inspect properties author creator metadata", guide: "Select a PDF to see its page count and any embedded title, author, subject and creator fields.", input: "file", formats: ["PDF"], output: "JSON" },
  { id: "image-to-pdf", title: "Images to PDF", category: "pdf", icon: "image", description: "Convert PNG, JPEG and WebP images into a single PDF.", keywords: "photo jpg jpeg png webp image to convert pdf", guide: "Select and order your images. Each becomes one A4 page. For WebP, only the first frame is used, and large images are scaled to fit within 2,400 pixels per side.", input: "file", formats: ["PNG","JPEG","WebP"], output: "PDF", multiple: true, maxFiles: 8 },
  { id: "image-convert", title: "Image Converter", category: "image", icon: "image", description: "Convert between PNG, JPEG and WebP in batches.", keywords: "jpg jpeg png webp convert conversion picture batch", guide: "Select up to eight images and choose the output format. JPEG fills transparent pixels with white. Output files contain the rendered image without original embedded metadata.", input: "file", formats: ["PNG","JPEG","WebP"], output: "PNG / JPEG / WebP", fields: [choice("format","Output format",["PNG","JPEG","WebP"])], multiple: true, maxFiles: 8 },
  { id: "image-resize", title: "Image Resizer", category: "image", icon: "image", description: "Set an exact width or height while preserving aspect ratio.", keywords: "dimension size resolution pixels resize image photo smaller", guide: "Choose which edge to resize and enter its length in pixels. The other edge scales proportionally. Output is PNG.", input: "file", formats: ["PNG","JPEG","WebP"], output: "PNG", fields: [number("pixels","Target pixels (1–4096)","800"), choice("edge","Edge",["Width","Height"])] },
  { id: "image-rotate", title: "Image Rotator", category: "image", icon: "image", description: "Rotate a PNG, JPEG or WebP image and save it as PNG.", keywords: "rotate turn orientation photo picture clockwise", guide: "Choose an image and a clockwise rotation. The output canvas follows the new image dimensions.", input: "file", formats: ["PNG","JPEG","WebP"], output: "PNG", fields: [choice("angle","Clockwise rotation",["90","180","270"])] },
  { id: "image-info", title: "Image Dimensions", category: "image", icon: "image", description: "Inspect an image’s dimensions, format, and file size.", keywords: "dimensions image size resolution width height metadata aspect", guide: "Select an image to read the displayed dimensions and the original file size.", input: "file", formats: ["PNG","JPEG","WebP"], output: "JSON" },
  { id: "json-minify", title: "JSON Minifier", category: "developer", icon: "braces", description: "Remove insignificant whitespace from JSON.", keywords: "compact compress minify json", guide: "Paste or open valid JSON and run the minifier. Whitespace inside strings is preserved.", input: "text", formats: ["JSON"], output: "JSON", sample: '{\n  "ready": true\n}' },
  { id: "base64", title: "Base64 Encoder / Decoder", category: "developer", icon: "code", description: "Encode or decode Unicode text with Base64.", keywords: "base64 encode decode utf8", guide: "Select a direction. Decoding expects standard Base64 and returns UTF-8 text.", input: "text", fields: [choice("mode","Action",["Encode","Decode"])], sample: "Hello, world!" },
  { id: "url-codec", title: "URL Encoder / Decoder", category: "developer", icon: "code", description: "Encode or decode a URL component.", keywords: "percent url encode decode URI link query", guide: "Paste a URL component such as a query value. Encoding escapes reserved URL characters.", input: "text", fields: [choice("mode","Action",["Encode","Decode"])], sample: "notes & files" },
  { id: "uuid", title: "UUID Generator", category: "developer", icon: "code", description: "Generate one or more random version 4 UUIDs.", keywords: "uuid guid random id identifiers", guide: "Choose a count between 1 and 50. One UUID is returned per line.", fields: [number("count","Count","1")] },
  { id: "timestamp", title: "Unix Timestamp Converter", category: "developer", icon: "code", description: "Convert between epoch seconds and an ISO UTC datetime.", keywords: "unix epoch timestamp seconds utc date time", guide: "Enter integer epoch seconds, or choose ISO to seconds and enter a datetime such as 2025-01-01T12:00:00Z.", input: "text", fields: [choice("mode","Direction",["Seconds to ISO","ISO to seconds"])], sample: "1735689600" },
  { id: "json-to-csv", title: "JSON to CSV", category: "data", icon: "repeat", description: "Convert an array of flat JSON objects into a spreadsheet-ready CSV.", keywords: "convert json to csv spreadsheet export table", guide: "Paste an array of objects with scalar values. Missing values become blank cells. Spreadsheet formula prefixes are escaped.", input: "text", formats: ["JSON"], output: "CSV", sample: '[{"name":"Avery","score":10},{"name":"Riley","score":8}]' },
  { id: "csv-dedupe", title: "Remove Duplicate CSV Rows", category: "data", icon: "table", description: "Keep the first copy of each distinct CSV row.", keywords: "csv dedup remove duplicates clean data spreadsheet", guide: "Paste a CSV with a header. Every field is compared exactly and the original row order is retained.", input: "text", formats: ["CSV"], output: "CSV", sample: "name,score\nAvery,10\nAvery,10\nRiley,8" },
  { id: "csv-summary", title: "CSV Summary", category: "data", icon: "chart", description: "Count rows and check each CSV column for empty cells.", keywords: "missing values analyze count spreadsheet csv statistics", guide: "Paste a CSV with unique headers to count rows, nonempty cells and blank cells in each column.", input: "text", formats: ["CSV"], output: "JSON", sample: "name,score\nAvery,10\nRiley," },
  { id: "text-case", title: "Case Converter", category: "text", icon: "text", description: "Change text to uppercase or lowercase.", keywords: "capital letters lowercase uppercase transform text", guide: "Paste text and choose the output case.", input: "text", formats: ["TEXT"], fields: [choice("mode","Case",["Uppercase","Lowercase"])], sample: "One clean workspace." },
  { id: "text-lines", title: "Remove Duplicate Lines", category: "text", icon: "text", description: "Remove exactly matching lines while preserving order.", keywords: "dedupe clean duplicate lines text", guide: "Paste a list on separate lines. Matching lines are compared case-sensitively, and the first copy is retained.", input: "text", formats: ["TEXT"], sample: "PDF\nCSV\nPDF\nJSON" },
  { id: "slug", title: "Slug Generator", category: "text", icon: "text", description: "Convert a title to a lowercase URL slug.", keywords: "slug friendly url permalink kebab", guide: "Paste a title. Accents on Latin characters are stripped and groups of non-ASCII letters, punctuation, and spaces become hyphens.", input: "text", formats: ["TEXT"], sample: "Café & Co. Workshop" },
  { id: "hash", title: "SHA Hash Generator", category: "security", icon: "lock", description: "Compute a SHA-256 or SHA-512 digest of text.", keywords: "hash sha256 sha512 checksum digest sha-256 sha-512 text", guide: "Paste text and choose a hash algorithm. The digest is returned in hexadecimal.", input: "text", fields: [choice("algorithm","Algorithm",["SHA-256","SHA-512"])], sample: "hello" },
  { id: "checksum", title: "File Checksum Calculator", category: "security", icon: "lock", description: "Calculate a SHA-256 or SHA-512 digest of a local file.", keywords: "file hash verify calculate integrity sha256 checksum", guide: "Select any file up to 25 MB and choose a digest algorithm. Compare the result with a trusted expected checksum.", input: "file", fields: [choice("algorithm","Algorithm",["SHA-256","SHA-512"])] },
  { id: "random-token", title: "Random Token Generator", category: "security", icon: "key", description: "Generate cryptographically random bytes as hex or Base64url.", keywords: "secure random token secret key entropy generate", guide: "Select a byte count from 16 to 128 and choose an encoding.", fields: [number("bytes","Random bytes","32"), choice("encoding","Encoding",["Hex","Base64url"])] },
  { id: "break-even", title: "Break-even Calculator", category: "business", icon: "chart", description: "Find the minimum units needed to cover fixed costs.", keywords: "business break even fixed cost variable units price", guide: "Enter fixed costs, price per unit, and variable cost per unit. Price must exceed variable cost.", fields: [number("fixed","Fixed costs","1000"), number("price","Price per unit","25"), number("variable","Variable cost per unit","15")] },
  { id: "discount", title: "Discount Calculator", category: "business", icon: "chart", description: "Calculate savings and the final price after a discount.", keywords: "sale percent price savings discount", guide: "Enter an original price and a discount between 0 and 100 percent. Tax and fees are excluded.", fields: [number("price","Original price","100"), number("rate","Discount (%)","15")] },
  { id: "loan-emi", title: "Loan EMI Calculator", category: "business", icon: "chart", description: "Estimate monthly payments for a fixed-rate amortizing loan.", keywords: "loan EMI installment monthly payment interest finance", guide: "Enter principal, annual nominal interest rate and term in months. Assumes fixed monthly payments and excludes taxes, fees and insurance.", fields: [number("principal","Principal","10000"), number("rate","Annual interest (%)","6"), number("months","Term (months)","36")] },
  { id: "percentage", title: "Percentage Calculator", category: "general", icon: "chart", description: "Find a percentage of a value or express a part as a percent.", keywords: "percent percentage math number part whole", guide: "Choose a direction and enter two numbers. The second number represents the base value or whole.", fields: [choice("mode","Calculation",["Percent of value","Part as percent"]), number("a","Percent or part","15"), number("b","Base value or whole","200")] },
  { id: "unit-convert", title: "Length Converter", category: "general", icon: "grid", description: "Convert between metric and imperial length units.", keywords: "unit convert length meter kilometer miles feet inches measurement", guide: "Enter a value and choose source and destination units.", fields: [number("value","Value","1"), choice("from","From",["Kilometers","Meters","Centimeters","Miles","Feet","Inches"]), choice("to","To",["Miles","Kilometers","Meters","Centimeters","Feet","Inches"])] },
  { id: "csv-reshape", title: "CSV Pivot & Unpivot", category: "data", description: "Reshape long and wide CSV data, count records, or sum decimal values on this device.", keywords: "pivot table unpivot reshape melt long to wide wide to long aggregate group cross tab spreadsheet", guide: "Choose two grouping columns to pivot, or select the columns to turn into rows. Preview the result, then download the full CSV. Input limit: 1 MB.", input: "file", studio: "csv-reshape", formats: ["CSV"], output: "CSV", maxInputBytes: 1_000_000 },
  { id:"csv-delimiters",title:"CSV Delimiter Converter",category:"data",description:"Convert comma, semicolon, tab, and pipe separated files without losing quoted fields.",keywords:"CSV TSV PSV spreadsheet Excel regional separators delimiter convert semicolon tab pipe comma",guide:"Open a UTF-8 file or paste up to 1 MB. Select the original delimiter and the target delimiter, review the preview, then download the complete result. Headerless input is supported.",studio:"csv-delimiters",formats:["CSV","TEXT"],output:"CSV, TSV or text" },
  { id: "csv-reconciliation", title: "CSV Reconciliation", category: "data", description: "Compare two CSVs by exact keys and optional amounts to find missing, duplicate, or differing records.", keywords: "reconcile compare composite keys amounts match spreadsheet join missing duplicates audit two csv files", guide: "Open both CSVs, choose one or more matching key columns, and optionally compare amounts in the same currency or unit. Download the report with source record numbers. Both files stay in your browser.", studio: "csv-reconciliation", output: "CSV report" },
  { id: "csv-schema", title: "CSV Schema Validator", category: "data", description: "Check CSV columns against rules for data types, required values, and uniqueness.", keywords: "csv schema validate spreadsheet import compliance required unique types check date number boolean records quality", guide: "Open a UTF-8, comma-delimited CSV with a header row or paste its contents. Choose data types, required values, and unique values per column, then inspect and export the issue report. Processing runs in your browser.", studio: "csv-schema", output: "CSV issue report" },
  { id:"xlsx-to-csv",title:"Excel Workbook to CSV",category:"data",description:"Preview a worksheet in an Excel .xlsx workbook and export its saved values to CSV.",keywords:"xlsx excel worksheets book spreadsheet viewer converter preview export csv",guide:"Open an unencrypted .xlsx file up to 8 MB, pick a worksheet, then download its saved values. Excel number formats are not applied, dates may be numbers, and formulas are not recalculated.",input:"file",studio:"office",formats:["XLSX"],output:"CSV",maxInputBytes:8_000_000 },
  { id:"docx-text-extractor",title:"Word Document to Text",category:"pdf",description:"Preview, copy, and download the main body text of a Word .docx document.",keywords:"docx word document extract plain text preview copy convert txt",guide:"Open an unencrypted .docx file up to 8 MB. Main-body paragraphs, line breaks, and tabs are preserved. Formatting, images, text boxes, headers, footers, and notes are not included.",input:"file",studio:"office",formats:["DOCX"],output:"TXT",maxInputBytes:8_000_000 },
  ...workflowTools,...videoTools,...studioTools,...documents,...daily,...calculatorTools,...operationTools,
];

export type Tool = Definition & {
  slug: string; subcategory: string; environment: "browser"; maxBytes: number; permissions: [];
  implementation: "implemented"; testStatus: "verified"; version: string; seo: { title: string; description: string }; related: string[];
};
const grouped = new Map(categories.map(c=>[c.id, definitions.filter(t=>t.category===c.id).map(t=>t.id)]));
function relatedTools(tool:Definition){
  const ids=grouped.get(tool.category)!;
  const index=ids.indexOf(tool.id);
  return [ids[index-1],ids[index+1],ids[index+2],...ids.slice(0,4)].filter((id,i,list)=>!!id && id!==tool.id && list.indexOf(id)===i).slice(0,3);
}
const customIcons:Record<string,string>={"image-crop":"crop","image-rotate":"rotate","image-resize":"resize","image-colors":"pick","image-flip":"flip","image-watermark":"stamp","photo-editor":"edit","image-border":"frame","image-blur":"blur","strip-metadata":"metadata","meme-maker":"text","screenshot-studio":"camera","pdf-annotate":"highlight","pdf-links":"link","pdf-bookmarks":"bookmark","pdf-ocr":"scan","pdf-text-editor":"write","pdf-editor":"write","pdf-sign":"signature","pdf-whiteout":"erase","pdf-shapes":"draw","pdf-logo":"image","zip-create":"archive","zip-extract":"archive","hex-color-picker":"pick","contrast-studio":"contrast"};
export const tools: Tool[] = definitions.map(tool => ({
  ...tool, icon:customIcons[tool.id]??tool.icon, slug: tool.id, subcategory: tool.input === "file" ? "Files" : "Utilities",
  environment: "browser", maxBytes: tool.maxInputBytes ?? (tool.input === "file" ? 25_000_000 : 1_000_000),
  permissions: [], implementation: "implemented", testStatus: "verified", version: "1.0.0",
  seo: { title: tool.title, description: tool.description },
  related: relatedTools(tool),
}));
export const highlights = definitions.slice(0, 8).map(tool => tool.id);
export const toolPath = (id: string) => "/tools/" + id;
const byId=new Map(tools.map(t=>[t.id,t]));
export const getTool = (id: string) => byId.get(id);
export const getCategory = (id: string) => categories.find(category => category.id === id);
const fileAliases = new WeakMap<Tool, string>();
function searchableFileAliases(tool: Tool) {
  const cached = fileAliases.get(tool);
  if (cached !== undefined) return cached;
  const aliases = (toolFileFormatSpec(tool).accept ?? "").split(",").filter(value => value.startsWith(".")).map(value => value.slice(1)).join(" ");
  fileAliases.set(tool, aliases);
  return aliases;
}
export function searchTools(query: string, list = tools, limit = 30) {
  const words = query.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const stop = new Set(["i","want","need","a","the","can","to","into","how","do","my","for","please","with","of","you","in","is","an","noxtez","tool","tools","it","which","what","does","use","me"]);
  const tokens = words.filter(word => !stop.has(word));
  if (!tokens.length) return query.trim() ? [] : list.slice(0, limit);
  const exact = words.join(" ");
  const scored = list.map(tool => {
    const title = tool.title.toLowerCase();
    const aliases = tool.id+" "+tool.keywords.toLowerCase() + " " + (tool.formats ?? []).join(" ").toLowerCase() + " " + searchableFileAliases(tool);
    const indexed = (title + " " + aliases + " " + tool.description.toLowerCase()).match(/[a-z0-9]+/g) ?? [];
    const matches = tokens.filter(token => indexed.some(word => word === token || (token.length > 2 && (word.startsWith(token) || token === word + "s"))));
    const score = matches.reduce((sum, token) => sum + (title.includes(token) ? 7 : aliases.includes(token) ? 4 : 1), 0);
    return { tool, matched: matches.length, score: score + (matches.length===tokens.length?12:0) + 5*matches.length + (title === query.trim().toLowerCase() || tool.id === query.trim().toLowerCase() ? 1000 : 0) + (title.includes(exact) && exact.length > 2 ? 9 : 0) };
  });
  return scored.filter(entry => entry.matched > 0).sort((a,b) => b.score - a.score || b.matched - a.matched).slice(0, limit).map(entry => entry.tool);
}

