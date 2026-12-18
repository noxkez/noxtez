import type { Format, Tool } from "./catalog";

export const MAX_FILE_BYTES = 25_000_000;
export const MAX_BATCH_BYTES = 70_000_000;
export const acceptFor = (formats?: Format[]) => formats?.map(format => ({
  PDF: ".pdf", JPEG: ".jpg,.jpeg", PNG: ".png", WebP: ".webp", JSON: ".json", CSV: ".csv", TEXT: ".txt,.md,.log,.jsonl,.yaml,.yml"
}[format])).join(",");

export async function detectFile(file: File): Promise<Format | null> {
  if (!file.size || file.size > MAX_FILE_BYTES) return null;
  const prefix = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
  const starts = (...bytes: number[]) => bytes.every((value, index) => prefix[index] === value);
  const text = new TextDecoder().decode(prefix);
  if (text.slice(0,1024).includes("%PDF-")) return "PDF";
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "PNG";
  if (starts(0xff, 0xd8, 0xff)) return "JPEG";
  if (text.slice(0,4) === "RIFF" && text.slice(8,12) === "WEBP") return "WebP";
  if (prefix.includes(0) || /[\u0001-\u0008\u000B\u000C\u000E-\u001F]/u.test(text)) return null;
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(prefix, { stream: file.size > prefix.length });
  } catch { return null; }
  const extension = file.name.toLowerCase().split(".").pop();
  if (extension === "json") return "JSON";
  if (extension === "csv") return "CSV";
  if (["txt", "md", "log","jsonl","yaml","yml"].includes(extension ?? "")) return "TEXT";
  return null;
}

export async function validateFiles(tool: Tool, files: File[]) {
  if (!files.length) throw new Error("Choose a file to continue.");
  if (files.length > (tool.maxFiles ?? 1)) throw new Error("This tool accepts up to " + (tool.maxFiles ?? 1) + " file(s).");
  if (files.some(file => !file.size || file.size > tool.maxBytes)) throw new Error("Each file must be nonempty and smaller than the stated size limit.");
  const batchLimit = tool.maxInputBatchBytes ?? MAX_BATCH_BYTES;
  if (files.reduce((total,file) => total + file.size, 0) > batchLimit) throw new Error("Keep the combined batch within " + fileSize(batchLimit) + ".");
  if (tool.formats) {
    for (const file of files) {
      const format = await detectFile(file);
      if (!format || !tool.formats.includes(format)) throw new Error(file.name + " does not match a supported file format.");
    }
  }
}
export function compatibleTools(list: Tool[], format: Format, bytes: number) {
  return list.filter(tool => tool.formats?.includes(format) && tool.maxBytes >= bytes);
}

let staged: { id: string; files: File[] } | undefined;
export function stageFiles(id: string, files: File[]) { staged = { id, files }; }
export function takeFiles(id: string) {
  if (staged?.id !== id) return [];
  const files = staged.files;
  staged = undefined;
  return files;
}

export function fileSize(bytes: number) {
  if (bytes < 1000) return bytes + " B";
  if (bytes < 1_000_000) return (bytes / 1000).toFixed(1) + " KB";
  return (bytes / 1_000_000).toFixed(1) + " MB";
}

