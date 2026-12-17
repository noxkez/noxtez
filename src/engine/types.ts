export type ToolRequest = { id: string; text: string; values: Record<string, string>; files: File[]; workflow?:"csv-cleanup" };
export type ToolOutput = { text?: string; rows?: Record<string, string | number>[]; files?: { name: string; blob: Blob }[] };
export function numeric(raw: string | undefined, label: string, min = -1e12, max = 1e12, integer = false) {
  const value = Number(raw);
  if (!raw?.trim() || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
    throw new Error(label + " must be " + (integer ? "a whole number" : "a number") + " between " + min + " and " + max + ".");
  }
  return value;
}
export function outputFile(name: string, blob: Blob): ToolOutput { return { files: [{ name, blob }] }; }
export const formatNumber = (value: number, decimals = 2) => new Intl.NumberFormat("en", {
  maximumFractionDigits: decimals, minimumFractionDigits: decimals
}).format(value);

