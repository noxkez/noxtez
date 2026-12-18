export function isHomeSlotCount(value:unknown):value is number {
  return typeof value==="number" && Number.isInteger(value) && value>=0 && value<=24;
}

export async function saveOwnerChange(write:()=>Promise<void>,refresh?:()=>Promise<void>):Promise<"saved"|"saved_needs_reload"> {
  // A rejected mutation must still be reported as a real failure. Once accepted,
  // only the read may be retried, never replay the confirmed write to recover the view.
  await write();
  if(refresh){
    try{await refresh();}
    catch{return "saved_needs_reload";}
  }
  return "saved";
}
