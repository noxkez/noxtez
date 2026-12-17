import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { categories,toolPath } from "@/lib/catalog";
import { siteUrl } from "@/lib/brand";
import { databaseConfigured } from "@/server/db";
import { readCatalog,readTezSettings } from "@/server/settings";

export const dynamic = "force-dynamic";
export default async function sitemap():Promise<MetadataRoute.Sitemap> {
  if (databaseConfigured()) await connection();
  const [{list},tez] = await Promise.all([readCatalog(),readTezSettings()]);
  const pages = ["/","/tools","/about","/contact","/privacy","/terms","/community"];
  if (tez.enabled) pages.push("/tez");
  if (list.some(tool => tool.id === "csv-dedupe") && list.some(tool => tool.id === "csv-to-json")) pages.push("/workflows/csv-cleanup");
  return [...pages,...categories.filter(category => list.some(tool => tool.category === category.id)).map(category => "/categories/"+category.id),...list.map(tool => toolPath(tool.id))]
    .map(path => ({url:new URL(path,siteUrl).href}));
}

