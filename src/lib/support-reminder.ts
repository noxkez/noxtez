"use client";

import { useEffect } from "react";

export const supportReminderInterval = 30 * 60 * 1000;
const firstDelay = 60_000;
const idleTime = 30_000;
const retryTime = 10_000;
const sessionKey = "noxtez:coffee-next-in-tab:v1";
const sharedKey = "noxtez:coffee-next-across-tabs:v1";

function storedDue(storage:Storage, key:string, now:number):number|undefined {
  const raw=storage.getItem(key);
  if(raw===null)return undefined;
  const value=/^\d{1,16}$/.test(raw)? Number(raw) : NaN;
  if (!Number.isSafeInteger(value)||value<=0||value>now+supportReminderInterval) throw new Error("Invalid support reminder clock");
  return value;
}

function due(now:number) {
  const start=storedDue(sessionStorage,sessionKey,now);
  const shared=storedDue(localStorage,sharedKey,now);
  if(start!==undefined)return Math.max(start,shared??0);
  const first=now+firstDelay;
  sessionStorage.setItem(sessionKey,String(first));
  return Math.max(first,shared??0);
}

function reserve(now:number) {
  const next=String(now+supportReminderInterval);
  localStorage.setItem(sharedKey,next);
  sessionStorage.setItem(sessionKey,next);
}

export function postponeSupportReminder() {
  try {
    // Manual support still works when the browser refuses reminder storage.
    reserve(Date.now());
  } catch { /* No automatic prompt without a usable coordination clock. */ }
}

export function useSupportReminder(enabled:boolean,path:string,open:()=>void) {
  useEffect(()=>{
    if(!enabled||!navigator.locks)return;
    // Only landing/browse pages can auto-prompt. Workbench, tool editors,
    // community, owner, and settings always require a deliberate click.
    const allowed=path==="/"||path==="/tools"||path.startsWith("/categories/");
    if(!allowed){
      try {due(Date.now());}catch{/* Fail quiet on invalid or restricted storage. */}
      return;
    }
    let cancelled=false, checking=false, timer:number|undefined;
    let lastActivity=Date.now();
    function idle(now:number) {
      const expression="input,textarea,select,button,a[href],[contenteditable]:not([contenteditable=false]),[role=textbox]";
      return !cancelled&&document.visibilityState==="visible"&&document.hasFocus()&&
        now-lastActivity>=idleTime&&!document.querySelector("dialog[open],[data-support-busy]")&&
        !(document.activeElement instanceof Element&&document.activeElement.closest(expression));
    }
    function changed(){lastActivity=Date.now();}
    const signals=["pointerdown","pointermove","keydown","wheel","touchstart","input","dragover"] as const;
    function schedule(delay:number){if(!cancelled){window.clearTimeout(timer);timer=window.setTimeout(()=>void tick(),delay);}}
    async function tick() {
      if(cancelled||checking)return;
      checking=true;
      try {
        const now=Date.now(), next=due(now);
        if(next>now){schedule(next-now);return;}
        if(!idle(now)){schedule(retryTime);return;}
        await navigator.locks.request(sharedKey,{ifAvailable:true},lock=>{
          const now=Date.now();
          if(!lock||!idle(now)||due(now)>now)return;
          reserve(now);
          open();
        });
        if(!cancelled)schedule(Math.max(retryTime,due(Date.now())-Date.now()));
      } catch { /* Do not retry bad storage or show an uncoordinated prompt. */ }
      finally{checking=false;}
    }
    function attention(){changed();void tick();}
    for (const event of signals) window.addEventListener(event,changed,{capture:true,passive:true});
    window.addEventListener("focus",attention);
    document.addEventListener("visibilitychange",attention);
    window.addEventListener("storage",wake);
    function wake(event:StorageEvent) {if(event.key===sharedKey)void tick();}
    void tick();
    return ()=>{
      cancelled=true;window.clearTimeout(timer);
      for(const event of signals)window.removeEventListener(event,changed,true);
      window.removeEventListener("focus",attention);
      document.removeEventListener("visibilitychange",attention);
      window.removeEventListener("storage",wake);
    };
  },[enabled,path,open]);
}
