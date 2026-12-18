import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { HttpError,hash } from "./http";
import type { Database } from "./db";
import { ownerAuthConfig } from "./owner-supabase";
import { publicAvatarSql } from "./profile-avatar";

export const guestCookie = "noxtez_community";
export const adminCookie = "noxtez_owner_v2";
export type Profile = { id:string; username:string; display_name:string; bio:string; avatar:string; suspended:boolean };
const cookiePattern = /^[0-9a-f]{64}$/;
export async function guest(db:Database) {
  const token = (await cookies()).get(guestCookie)?.value;
  if (!token || !cookiePattern.test(token)) return null;
  const [profile] = await db.query<Profile>(
    "SELECT p.id,p.username,p.display_name,p.bio," + publicAvatarSql + " AS avatar,p.suspended FROM noxtez.sessions s JOIN noxtez.profiles p ON s.profile_id=p.id WHERE s.token_hash=$1 AND NOT s.is_admin AND s.expires_at > now()", [hash(token)]);
  return profile ?? null;
}
export async function admin(db:Database) {
  const token = (await cookies()).get(adminCookie)?.value;
  return token ? adminWithToken(db,token) : false;
}
export async function adminWithToken(db:Database,token:string){
  if(!cookiePattern.test(token))return false;
  const digest=adminTokenHash(token);
  return digest ? Boolean((await db.query("SELECT 1 FROM noxtez.sessions WHERE token_hash=$1 AND is_admin AND expires_at > now()",[digest])).length) : false;
}
export async function requireGuest(db:Database) {
  const profile = await guest(db);
  if (!profile) throw new HttpError(401,"Create a community identity to continue.");
  if (profile.suspended) throw new HttpError(403,"This community identity is suspended.");
  return profile;
}
export async function requireAdmin(db:Database) {
  if (!await admin(db)) throw new HttpError(403,"Owner authentication is required.");
}
export function session() { return randomBytes(32).toString("hex"); }
function ownerSessionLifetime(){ return ownerAuthConfig()?.passwordOnly ? 3600 : 8*3600; }
export async function insertSession(db:Database,token:string,id:string|null,isAdmin:boolean) {
  const duration = isAdmin ? ownerSessionLifetime() : 30 * 86400;
  const digest=isAdmin?adminTokenHash(token):hash(token);
  if(!digest)throw new HttpError(404,"Page not found.");
  await db.query("INSERT INTO noxtez.sessions(token_hash,profile_id,is_admin,expires_at) VALUES($1,$2,$3,now()+$4::int*interval '1 second')",[digest,id,isAdmin,duration]);
}
export function setSession(response:NextResponse,request:Request,key:string,token:string) {
  const secure = new URL(process.env.SITE_URL || request.url).protocol === "https:";
  response.cookies.set(key,token,{ path:"/",sameSite:"strict",httpOnly:true,secure,maxAge:!token ? 0 : key === adminCookie ? ownerSessionLifetime() : 30*86400 });
}
export const adminConfigured = () => Boolean(ownerAuthConfig());
export function adminTokenHash(token:string){
  const config=ownerAuthConfig();
  if(!config)return null;
  const scope=config.passwordOnly?"owner-supabase-password-v1:":"owner-supabase-v1:";
  return hash(scope+config.origin+":"+config.uid+":"+token);
}
