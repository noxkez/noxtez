import {colorDraft,numberDraft} from "./edit-draft";
import type {AddedObject} from "./pdf-object-layer";
import type {Action,Point} from "./pdf-actions";

const marks=new Set(["Add text","Note","Check","Highlight","Underline","StrikeOut"]);
export const MAX_PDF_DRAFT_MARKS=40;
type SafeMark=Pick<AddedObject,"id"|"page"|"action">;

export function safePdfDraftMarks(value:unknown):SafeMark[]{
  if(!Array.isArray(value))return [];
  const seen=new Set<number>();
  return value.flatMap((stored):SafeMark[]=>{
    if(!stored||typeof stored!=="object")return [];
    const {id,page,action}=stored;
    if(!Number.isInteger(id)||id<1||id>1_000_000||seen.has(id)||!Number.isInteger(page)||page<0||page>=80||
      !action||typeof action!=="object"||!marks.has(action.kind)||action.picture||!Array.isArray(action.points))return [];
    const maximum=["Add text","Note","Check"].includes(action.kind)?1:2;
    if(action.points.length!==maximum||!action.points.every((p:unknown)=>Array.isArray(p)&&p.length===2&&p.every(v=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1)))return [];
    const safe:Action={
      kind:action.kind,points:action.points.map(([x,y]:Point):Point=>[x,y]),command:"add",index:-1,
      size:numberDraft(action.size,6,60,16),ink:colorDraft(action.ink,"#5b34bd"),
      value:typeof action.value==="string"?action.value.slice(0,2000):"",
    };
    seen.add(id);return [{id,page,action:safe}];
  }).slice(0,MAX_PDF_DRAFT_MARKS);
}
