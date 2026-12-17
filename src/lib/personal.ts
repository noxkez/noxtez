"use client";

import { useSyncExternalStore } from "react";

type Personal = { favorite: string[]; recent: string[]; counts:Record<string,number> };
const initial: Personal = { favorite:[], recent:[], counts:{} };
let snapshot = initial;
let source: string | null = null;
const key = "noxtez:personal";
function read() {
  try {
    const next = localStorage.getItem(key);
    if (next !== source) {
      source = next;
      const loaded = next ? JSON.parse(next) as Partial<Personal> : initial;
      snapshot = {
        favorite: Array.isArray(loaded.favorite) ? loaded.favorite.filter(item => typeof item === "string").slice(0,100) : [],
        counts:loaded.counts && typeof loaded.counts==="object"?Object.fromEntries(Object.entries(loaded.counts).filter(([k,n])=>/^[a-z0-9-]+$/.test(k)&&Number.isSafeInteger(n)&&n>0)): {},
        recent: Array.isArray(loaded.recent) ? loaded.recent.filter(item => typeof item === "string").slice(0,30) : []
      };
    }
  } catch { /* Preserve an in-memory session when storage is unavailable. */ }
  return snapshot;
}
function subscribe(callback: () => void) {
  window.addEventListener("noxtez:personal", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("noxtez:personal", callback);
    window.removeEventListener("storage", callback);
  };
}
export function usePersonal() { return useSyncExternalStore(subscribe, read, () => initial); }
function update(value: Personal) {
  snapshot = value;
  source = JSON.stringify(value);
  try { localStorage.setItem(key,source); } catch { source = null; }
  window.dispatchEvent(new Event("noxtez:personal"));
}
export function toggleFavorite(id: string) {
  const current = read();
  update({ ...current, favorite: current.favorite.includes(id) ? current.favorite.filter(item => item !== id) : [id,...current.favorite].slice(0,100) });
}
export function recordRecent(id: string) {
  try {if(localStorage.getItem("noxtez:no-tools")==="1")return;} catch {return;}
  const current = read();
  update({ ...current, counts:{...current.counts,[id]:(current.counts[id]??0)+1}, recent:[id,...current.recent.filter(item => item !== id)].slice(0,30) });
}


export function clearRecent(){update({...read(),recent:[],counts:{}});}
export function clearPersonal() {
  for (const key of ["noxtez:personal","noxtez:quick","noxtez:no-tools","noxtez:motion","noxtez:large","noxtez:bucket","noxtez:theme","noxtez:collapsed","noxtez:notes","noxtez:checklist","noxtez:history","noxtez:copies"]) localStorage.removeItem(key);
  source = null;
  snapshot = initial;
  window.dispatchEvent(new Event("noxtez:personal"));
}
