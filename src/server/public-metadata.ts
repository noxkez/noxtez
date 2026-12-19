import type { Database } from "./db";
import { highlights,tools } from "@/lib/catalog";

type ToolRule = {slug:string; enabled:boolean; featured:boolean|null};
type CategoryRule = {slug:string; enabled:boolean};
export type PublicTezOverrides = Partial<{enabled:boolean;general:boolean;provider:string;model:string;prompts:string[]}>;
type CatalogRules = {tool_rules:ToolRule[]; category_rules:CategoryRule[]};
type PublicRules = CatalogRules & {tez_rules:PublicTezOverrides|null};

const catalogColumns =
  "(SELECT COALESCE(jsonb_agg(jsonb_build_object('slug',slug,'enabled',enabled,'featured',featured)), '[]'::jsonb) FROM noxtez.tool_settings) AS tool_rules, " +
  "(SELECT COALESCE(jsonb_agg(jsonb_build_object('slug',slug,'enabled',enabled)), '[]'::jsonb) FROM noxtez.category_settings) AS category_rules";
const publicTezColumn =
  "(SELECT jsonb_strip_nulls(jsonb_build_object('enabled',value->'enabled','general',value->'general'," +
  "'provider',value->'provider','model',value->'model','prompts',value->'prompts')) FROM noxtez.settings WHERE key='tez') AS tez_rules";

// Both catalog selectors are read in one statement and, on Workers, one
// transient connection. The public snapshot adds only public-safe Tez inputs.
export async function readCatalogRules(db:Database):Promise<CatalogRules>{
  const [row]=await db.query<CatalogRules>("SELECT "+catalogColumns);
  if(!row)throw new Error("Catalog rules returned no snapshot.");
  return row;
}
export async function readPublicMetadataRules(db:Database):Promise<PublicRules>{
  const [row]=await db.query<PublicRules>("SELECT "+catalogColumns+", "+publicTezColumn);
  if(!row)throw new Error("Public metadata returned no snapshot.");
  return row;
}
export function applyCatalogRules({tool_rules:entries,category_rules:categories}:CatalogRules){
  const rules = new Map(entries.map(item => [item.slug,item]));
  const disabled = new Set(categories.filter(item => !item.enabled).map(item => item.slug));
  const list = tools.filter(tool => rules.get(tool.id)?.enabled !== false && !disabled.has(tool.category));
  return { list,featured:[...new Set([...entries.filter(item => item.featured).map(item => item.slug), ...highlights.filter(id => rules.get(id)?.featured !== false)])] };
}
