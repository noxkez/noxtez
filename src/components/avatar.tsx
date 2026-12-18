"use client";

import { avatarColors } from "@/lib/community-public";
import { useLocalProfilePhoto } from "@/lib/profile-photo";

export function Avatar({ id,name,theme,localPreview }: { id?:string;name:string;theme:string;localPreview?:string|null }) {
  const saved = useLocalProfilePhoto(id);
  const displayPhoto = localPreview === undefined ? saved : localPreview;
  if (displayPhoto) return <img className="avatar" alt="" width="34" height="34" src={displayPhoto}/>;
  const initials = name.trim().split(/\s+/u).slice(0,2).map(word => Array.from(word)[0]).join("").toUpperCase();
  return <span className={"avatar tone-"+(avatarColors.includes(theme) ? theme : "violet")} aria-hidden="true">{initials || "?"}</span>;
}
