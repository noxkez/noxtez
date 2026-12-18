"use client";

import { useSyncExternalStore } from "react";

const key = "noxtez:profile-photo";
const changed = "noxtez:profile-photo";
const jpeg = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/u;

function readPhoto(id?:string) {
  if (!id) return null;
  try {
    const raw = localStorage.getItem(key);
    if (!raw || raw.length > 64_000) return null;
    const stored = JSON.parse(raw) as { id?:unknown; image?:unknown };
    return stored.id === id && typeof stored.image === "string" && jpeg.test(stored.image) ? stored.image : null;
  } catch { return null; }
}

function subscribe(listener:()=>void) {
  function sync(event:StorageEvent) { if (event.key === key || event.key === null) listener(); }
  window.addEventListener(changed,listener);
  window.addEventListener("storage",sync);
  return () => {
    window.removeEventListener(changed,listener);
    window.removeEventListener("storage",sync);
  };
}

export function useLocalProfilePhoto(id?:string) {
  return useSyncExternalStore(id ? subscribe : () => () => {},() => readPhoto(id),() => null);
}

export function saveLocalProfilePhoto(id:string,image:string|null) {
  if (image === null) {
    if (readPhoto(id)) localStorage.removeItem(key);
  } else {
    if (image.length > 63_500 || !jpeg.test(image)) throw new Error("That local photo could not be saved. Choose another image.");
    localStorage.setItem(key,JSON.stringify({id,image}));
  }
  window.dispatchEvent(new Event(changed));
}

export function clearLocalProfilePhoto() {
  localStorage.removeItem(key);
  window.dispatchEvent(new Event(changed));
}
