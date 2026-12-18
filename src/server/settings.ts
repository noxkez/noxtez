import { cache } from "react";
import { connection } from "next/server";
import { highlights,tools } from "@/lib/catalog";
import { databaseConfigured,getDb } from "./db";
import { publicDatabaseRead } from "./public-db";

export const defaultTez = {
  enabled:true, general:false, provider:"", model:"", dailyRequests:150, inputPrice:0, outputPrice:0,
  prompts:["Merge several PDFs","Convert JSON to CSV","Calculate my profit margin","Resize an image"]
};
export type TezSettings = typeof defaultTez;
type ConfiguredProvider = { endpoint:string; apiKey:string; models:string[]; tokenParameter:"max_tokens"|"max_completion_tokens"; streamUsage:boolean };
export function configuredProviders() {
  const map = new Map<string,ConfiguredProvider>();
  const add = (id:string, base:string, apiKey:string, models:string[], tokenParameter:unknown,streamUsage:unknown) => {
    if (!/^[a-z0-9-]{1,30}$/.test(id) || !apiKey || !models.length) return;
    try {
      const url = new URL(base);
      if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) return;
      map.set(id,{ endpoint:url.href.replace(/\/+$/,"") + "/chat/completions",apiKey,models,
        tokenParameter:tokenParameter === "max_tokens" ? "max_tokens" : "max_completion_tokens",streamUsage:streamUsage === true });
    } catch { /* Invalid provider configuration stays unavailable. */ }
  };
  if (process.env.TEZ_API_KEY && process.env.TEZ_API_BASE && process.env.TEZ_MODEL) {
    add("default",process.env.TEZ_API_BASE,process.env.TEZ_API_KEY,process.env.TEZ_MODEL.split(",").map(value => value.trim()).filter(Boolean),process.env.TEZ_TOKEN_PARAMETER,process.env.TEZ_STREAM_USAGE === "1");
  }
  try {
    const extra: unknown = JSON.parse(process.env.TEZ_PROVIDERS_JSON || "{}");
    if (extra && typeof extra === "object") for (const [id,value] of Object.entries(extra)) {
      if (value && typeof value.baseUrl === "string" && typeof value.apiKey === "string" && Array.isArray(value.models)) {
        add(id,value.baseUrl,value.apiKey,value.models.filter((model:unknown) => typeof model === "string" && model.length <= 120),value.tokenParameter,value.streamUsage);
      }
    }
  } catch { /* Keep the default provider available if the additional configuration is invalid. */ }
  return map;
}
export async function readTezSettings():Promise<TezSettings> {
  const fallback = { ...defaultTez,enabled:process.env.TEZ_ENABLED !== "0",
    general:process.env.TEZ_GENERAL === "1", provider:"default", model:configuredProviders().get("default")?.models[0] ?? "" };
  if (!databaseConfigured()) return fallback;
  const [stored] = await (await getDb()).query<{value:Partial<TezSettings>}>("SELECT value FROM noxtez.settings WHERE key='tez'");
  return { ...fallback,...stored?.value, enabled:fallback.enabled && (stored?.value.enabled ?? true) };
}
const readPublicTez=publicDatabaseRead("tez_settings_unavailable",async()=>{
    const settings = await readTezSettings();
    const provider = configuredProviders().get(settings.provider);
    return { enabled:settings.enabled,general:Boolean(databaseConfigured() && settings.general && provider?.models.includes(settings.model)),prompts:settings.prompts };
},()=>({enabled:false,general:false,prompts:defaultTez.prompts}));
export const publicTezSettings = cache(async () => {
  if (databaseConfigured()) await connection();
  return readPublicTez();
});
export const readCatalog = async () => {
  if (!databaseConfigured()) return { list:tools, featured:highlights };
  const db = await getDb();
  const [entries,categories] = await Promise.all([
    db.query<{slug:string;enabled:boolean;featured:boolean|null}>("SELECT slug,enabled,featured FROM noxtez.tool_settings"),
    db.query<{slug:string;enabled:boolean}>("SELECT slug,enabled FROM noxtez.category_settings")
  ]);
  const rules = new Map(entries.map(item => [item.slug,item]));
  const disabled = new Set(categories.filter(item => !item.enabled).map(item => item.slug));
  const list = tools.filter(tool => rules.get(tool.id)?.enabled !== false && !disabled.has(tool.category));
  return { list,featured:[...new Set([...entries.filter(item => item.featured).map(item => item.slug), ...highlights.filter(id => rules.get(id)?.featured !== false)])] };
};
let lastPublicCatalog:Awaited<ReturnType<typeof readCatalog>>|undefined;
const readPublicCatalog=publicDatabaseRead("public_catalog_unavailable",async()=>{
  const catalog=await readCatalog();
  lastPublicCatalog=catalog;
  return catalog;
},()=>lastPublicCatalog??{list:tools,featured:highlights});
const getCatalog = cache(async () => {
  if (!databaseConfigured()) return readCatalog();
  await connection();
  return readPublicCatalog();
});
export const publicCatalog = async () => (await getCatalog()).list;
export const featuredTools = async () => {
  const { list,featured } = await getCatalog();
  return featured.flatMap(id => list.find(tool => tool.id === id) ?? []).slice(0,8);
};

