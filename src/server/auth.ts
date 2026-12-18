import { createHmac,randomBytes,timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { HttpError,hash } from "./http";
import type { Database } from "./db";
import { publicAvatarSql } from "./profile-avatar";

export const guestCookie = "noxtez_community";
export const adminCookie = "noxtez_owner";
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
  if (!adminConfigured() || !token || !cookiePattern.test(token)) return false;
  return Boolean((await db.query("SELECT 1 FROM noxtez.sessions WHERE token_hash=$1 AND is_admin AND expires_at > now()",[hash(token)])).length);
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
export async function insertSession(db:Database,token:string,id:string|null,isAdmin:boolean) {
  const duration = isAdmin ? 8 * 3600 : 30 * 86400;
  await db.query("INSERT INTO noxtez.sessions(token_hash,profile_id,is_admin,expires_at) VALUES($1,$2,$3,now()+$4::int*interval '1 second')",[hash(token),id,isAdmin,duration]);
}
export function setSession(response:NextResponse,request:Request,key:string,token:string) {
  const secure = new URL(process.env.SITE_URL || request.url).protocol === "https:";
  response.cookies.set(key,token,{ path:"/",sameSite:"strict",httpOnly:true,secure,maxAge:!token ? 0 : key === adminCookie ? 8*3600 : 30*86400 });
}
export const adminConfigured = () => (process.env.OWNER_ACCESS_KEY?.length ?? 0) >= 32 && /^[A-Z2-7]{32,104}={0,6}$/.test(process.env.OWNER_TOTP_SECRET ?? "");
function safeEqual(value:string,expected:string) {
  return timingSafeEqual(Buffer.from(hash(value),"hex"),Buffer.from(hash(expected),"hex"));
}
function base32(source:string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0,value = 0;
  const bytes = [];
  for (const char of source.replace(/=+$/u,"")) {
    value = (value << 5) | alphabet.indexOf(char); bits += 5;
    if (bits >= 8) { bytes.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(bytes);
}
export function totpAt(secret:string,step:number) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac("sha1",base32(secret)).update(counter).digest();
  const offset = digest[digest.length-1] & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6,"0");
}
export async function verifyOwner(db:Database,key:string,code:string,now = Date.now()) {
  if (!adminConfigured() || !safeEqual(key,process.env.OWNER_ACCESS_KEY!) || !/^\d{6}$/u.test(code)) return false;
  const secret = process.env.OWNER_TOTP_SECRET!;
  const step = Math.floor(now/30_000);
  const found = [step,step-1,step+1].find(offset => safeEqual(code,totpAt(secret,offset)));
  if (found === undefined) return false;
  return (await db.query("INSERT INTO noxtez.admin_totp_replays(step,expires_at) VALUES($1,now()+interval '2 minutes') ON CONFLICT DO NOTHING RETURNING step",[found])).length > 0;
}

