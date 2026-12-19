import { cache } from "react";
import { connection } from "next/server";
import { highlights,tools } from "@/lib/catalog";
import { databaseConfigured,getDb } from "./db";
import { publicDatabaseRead } from "./public-db";
import { applyCatalogRules,readCatalogRules,readPublicMetadataRules,type PublicTezOverrides } from "./public-metadata";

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
function fallbackTez(){
  return { ...defaultTez,enabled:process.env.TEZ_ENABLED !== "0",general:process.env.TEZ_GENERAL === "1",
    provider:"default",model:configuredProviders().get("default")?.models[0] ?? "" };
}
function resolveTez(overrides:Partial<TezSettings>|null|undefined){
  const fallback=fallbackTez();
  return { ...fallback,...overrides,enabled:fallback.enabled && (overrides?.enabled ?? true) };
}
export async function readTezSettings():Promise<TezSettings> {
  if (!databaseConfigured()) return fallbackTez();
  const [stored] = await (await getDb()).query<{value:Partial<TezSettings>}>("SELECT value FROM noxtez.settings WHERE key='tez'");
  return resolveTez(stored?.value);
}
const defaultCatalog={list:tools,featured:highlights};
export const readCatalog = async () => {
  if (!databaseConfigured()) return defaultCatalog;
  return applyCatalogRules(await readCatalogRules(await getDb()));
};
function presentTez(overrides:PublicTezOverrides|null,configured:boolean){
  const settings=resolveTez(overrides);
  const provider=configuredProviders().get(settings.provider);
  return { enabled:settings.enabled,general:Boolean(configured && settings.general && provider?.models.includes(settings.model)),prompts:settings.prompts };
}

const unavailableTez={enabled:false,general:false,prompts:defaultTez.prompts};
let lastPublicCatalog:Awaited<ReturnType<typeof readCatalog>>|undefined;
const readPublicSnapshot=publicDatabaseRead("public_metadata_unavailable",async()=>{
  const row=await readPublicMetadataRules(await getDb());
  return {catalog:applyCatalogRules(row),tez:presentTez(row.tez_rules,true),fresh:true};
},()=>({catalog:lastPublicCatalog??defaultCatalog,tez:unavailableTez,fresh:false}));

// React's request cache shares this read among layout, metadata and route
// consumers in one SSR request, not across Worker requests.
const getPublicSnapshot = cache(async () => {
  if (!databaseConfigured()) return {catalog:defaultCatalog,tez:presentTez(null,false)};
  await connection();
  const snapshot=await readPublicSnapshot();
  if(snapshot.fresh)lastPublicCatalog=snapshot.catalog;
  return snapshot;
});
const getCatalog=async()=>(await getPublicSnapshot()).catalog;
export const publicTezSettings=async()=>(await getPublicSnapshot()).tez;
export const publicCatalog = async () => (await getCatalog()).list;
export const featuredTools = async () => {
  const { list,featured } = await getCatalog();
  return featured.flatMap(id => list.find(tool => tool.id === id) ?? []).slice(0,8);
};

