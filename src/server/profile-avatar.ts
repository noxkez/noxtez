import { avatarColors } from "@/lib/community-public";
import { HttpError } from "./http";

// Until an owner-approved migration removes historical uploads, don't select or expose
// their bytes through guest profiles, public profiles, or community message payloads.
const colors = avatarColors.map(color => "'" + color + "'").join(",");
export const publicAvatarSql = "CASE WHEN p.avatar IN (" + colors + ") THEN p.avatar ELSE 'violet' END";

export function profileColor(value:unknown) {
  const color = value ?? "violet";
  if (typeof color !== "string" || !avatarColors.includes(color)) throw new HttpError(400,"Choose an avatar color. Profile photos stay in your browser.");
  return color;
}
