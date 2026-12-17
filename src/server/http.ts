import { createHash,createHmac } from "node:crypto";
import { NextResponse } from "next/server";
import type { Database } from "./db";

export class HttpError extends Error {
  constructor(public status:number,message:string) { super(message); }
}
export function response(data:unknown,status = 200) {
  return NextResponse.json(data,{ status,headers:{ "Cache-Control":"no-store" } });
}
export function apiError(error:unknown) {
  if (error instanceof HttpError) return response({ error:error.message },error.status);
  const failure = error as { name?:string; code?:string };
  console.error("request_failed",{ name:failure?.name ?? "Unknown",code:failure?.code ?? null });
  return response({ error:"The service could not complete this request. Try again shortly." },503);
}
export function requireOrigin(request:Request) {
  const expected = new URL(process.env.SITE_URL || request.url).origin;
  const origin = request.headers.get("origin");
  const localAlias=process.env.NOXTEZ_LOCAL_DB==="1" && /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(expected) && origin===expected.replace(/127\.0\.0\.1|localhost/, host=>host==="localhost"?"127.0.0.1":"localhost") && request.headers.get("host")===new URL(origin).host;
  if (!origin || (origin !== expected && !localAlias) || request.headers.get("sec-fetch-site") === "cross-site") throw new HttpError(403,"Request origin is not allowed.");
}
export async function body(request:Request,limit = 16_000):Promise<Record<string,unknown>> {
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") throw new HttpError(415,"Use application/json.");
  if (Number(request.headers.get("content-length") ?? 0) > limit || !request.body) throw new HttpError(413,"Request is too large or empty.");
  const reader = request.body.getReader();
  let bytes = 0, text = "";
  const decoder = new TextDecoder("utf-8",{fatal:true});
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > limit) { await reader.cancel(); throw new HttpError(413,"Request is too large."); }
      text += decoder.decode(chunk.value,{stream:true});
    }
    const value: unknown = JSON.parse(text + decoder.decode());
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
    return value as Record<string,unknown>;
  } catch (error) { if (error instanceof HttpError) throw error; throw new HttpError(400,"Provide a valid JSON object."); }
  finally { reader.releaseLock(); }
}
export function string(value:unknown,label:string,min:number,max:number) {
  const result = typeof value === "string" ? value.trim() : "";
  if (result.length < min || result.length > max || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(result)) throw new HttpError(400,label + " must have " + min + "–" + max + " characters.");
  return result;
}
export function slug(value:unknown) {
  const candidate = string(value,"Room",2,32);
  if (!/^[a-z][a-z0-9-]+$/u.test(candidate)) throw new HttpError(400,"Invalid room identifier.");
  return candidate;
}
export function bigint(value:unknown,label = "Message") {
  const id = string(value,label,1,19);
  if (!/^[1-9]\d*$/u.test(id) || BigInt(id) > 9_223_372_036_854_775_807n) throw new HttpError(400,"Invalid " + label.toLowerCase() + " identifier.");
  return id;
}
export function uuid(value: unknown) {
  const id = string(value,"ID",36,36);
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/iu.test(id)) throw new HttpError(400,"Invalid identifier.");
  return id.toLowerCase();
}
export function bool(value:unknown,label:string) {
  if (typeof value !== "boolean") throw new HttpError(400,label+" must be true or false.");
  return value;
}
export const hash = (value:string) => createHash("sha256").update(value).digest("hex");
export function sourceKey(request:Request) {
  const header = process.env.TRUSTED_CLIENT_IP_HEADER;
  const ip = header ? request.headers.get(header)?.trim().slice(0,96) : null;
  const secret = process.env.RATE_LIMIT_SECRET;
  return ip && secret ? createHmac("sha256",secret).update(ip).digest("hex") : "shared";
}
export async function rateLimit(db:Database,scope:string,subject:string,limit:number,windowSeconds:number) {
  const bucket = Math.floor(Date.now() / 1000 / windowSeconds);
  const [result] = await db.query<{count:number}>(
    "INSERT INTO noxtez.rate_buckets(scope,subject,bucket,count) VALUES($1,$2,$3,1) ON CONFLICT(scope,subject,bucket) DO UPDATE SET count=noxtez.rate_buckets.count+1 WHERE noxtez.rate_buckets.count < $4 RETURNING count",
    [scope,subject,bucket,limit]);
  if (!result) throw new HttpError(429,"Too many requests. Try again shortly.");
}

