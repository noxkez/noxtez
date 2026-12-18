export const DEFAULT_SPONSOR_DAYS=7;
export const SPONSOR_DAY_MS=86_400_000;
export type SponsorPublicationMode="keep"|"now"|"schedule"|"paused";

export function validSponsorDuration(value:unknown):value is number {
  return typeof value==="number"&&Number.isInteger(value)&&value>=1&&value<=365;
}

export function localSponsorTime(value?:string|null){
  if(!value)return "";
  const d=new Date(value);
  if(!Number.isFinite(d.getTime()))return "";
  const pad=(part:number)=>String(part).padStart(2,"0");
  return String(d.getFullYear()).padStart(4,"0")+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate())+"T"+pad(d.getHours())+":"+pad(d.getMinutes());
}

export function toSponsorUtc(input:unknown){
  if(typeof input!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/u.test(input))throw new Error("Choose a start and end time.");
  const d=new Date(input);
  // A DST gap and normalized invalid calendar date must not silently publish at a different time.
  if(!Number.isFinite(d.getTime())||localSponsorTime(d.toISOString())!==input)throw new Error("Choose a valid local date and time.");
  return d.toISOString();
}
