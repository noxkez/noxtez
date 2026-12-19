import type { Tool } from "./catalog";

const numericOrPages: Readonly<Record<string,Readonly<Record<string,RegExp>>>> = {
  "image-compress":{quality:/^\d{1,3}$/},
  "image-resize":{pixels:/^\d{1,5}$/},
  "pdf-split":{pages:/^[0-9,\-\s]{0,160}$/},
  "pdf-rotate":{pages:/^[0-9,\-\s]{0,160}$/},
  "pdf-reorder":{pages:/^[0-9,\-\s]{0,160}$/},
};

export function allowsGenericDraft(tool:Pick<Tool,"id"|"category">) {
  return tool.category!=="security"&&!/(?:password|passphrase|api[-_]?key|credentials?|secret|token|totp|jwt|private[-_]?key)/i.test(tool.id);
}

export function genericDraftOptions(tool:Pick<Tool,"id"|"category"|"fields">, values:Record<string,string>) {
  if(!allowsGenericDraft(tool))return {};
  return Object.fromEntries((tool.fields??[]).flatMap(field=>{
    const value=values[field.key];
    if(typeof value!=="string"||!Object.hasOwn(values,field.key)||/(?:password|passphrase|api.?key|secret|token|private.?key|authorization)/i.test(field.key+" "+field.label))return [];
    if(field.choices?.includes(value)||numericOrPages[tool.id]?.[field.key]?.test(value))return [[field.key,value]];
    return [];
  }));
}

export function allowsGenericDraftText(tool:Pick<Tool,"id"|"category">, input:string) {
  if(!allowsGenericDraft(tool))return false;
  // Recovery is optional; reject recognizable credential-bearing documents
  // without copying the input into logs, metrics, or other storage.
  const assigned=/(?:^|[\s{&,;"'])\s*(?:password|passphrase|api[\s_-]*key|access[\s_-]*token|refresh[\s_-]*token|client[\s_-]*secret|authorization|private[\s_-]*key|secret[\s_-]*key)[\s"']*[:=]/im;
  const token=/(?:\bBearer\s+\S{8,}|\b(?:sk-(?:proj-)?|gh[pousr]_|github_pat_|xox[baprs]-|AKIA|AIza)\w[\w-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|:\/\/[^@/\s]+:[^@/\s]+@)/i;
  return !assigned.test(input)&&!token.test(input);
}
