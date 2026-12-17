import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, Table2 } from "lucide-react";
import { toolPath } from "@/lib/catalog";
import { publicCatalog } from "@/server/settings";
import styles from "./csv.module.css";

const groups = [
  { title:"Edit & clean", description:"Edit a table, remove repeated rows, pivot data, or split and append files.", ids:["csv-studio","csv-dedupe","csv-reshape","csv-split","csv-append"] },
  { title:"Inspect & compare", description:"Summarize a file, check columns and types, reconcile two files, or chart the results.", ids:["csv-summary","csv-schema","csv-reconciliation","chart-studio"] },
  { title:"Convert & share", description:"Change CSV separators or move data between CSV, JSON and PDF.", ids:["csv-delimiters","csv-to-json","json-to-csv","csv-pdf"] },
] as const;

export const metadata: Metadata = {
  title:"CSV tools by task",
  description:"Find a browser-based tool to clean, compare or convert CSV files.",
  alternates:{ canonical:"/workflows/csv" },
};

export default async function CsvGateway() {
  const catalog = new Map((await publicCatalog()).filter(tool => tool.category === "data").map(tool => [tool.id,tool]));
  const available = groups.map(group => ({...group,tools:group.ids.flatMap(id => catalog.get(id) ?? [])})).filter(group => group.tools.length);
  return <>
    <nav className="breadcrumbs" aria-label="Breadcrumb"><Link href="/categories/data">Data &amp; Spreadsheets</Link><ChevronRight size={14} aria-hidden="true"/><b>CSV tools</b></nav>
    <header className="page-heading"><span className="tool-icon tone-green"><Table2 size={25} aria-hidden="true"/></span><h1>CSV tools by task</h1><p>Pick what you want to do with your spreadsheet. The tools process your files in your browser.</p></header>
    {available.length > 0 ? <div className={styles.groups}>{available.map(group => <section className={styles.group} key={group.title} aria-labelledby={"csv-group-"+group.ids[0]}>
      <h2 id={"csv-group-"+group.ids[0]}>{group.title}</h2><p>{group.description}</p>
      <ul className={styles.links}>{group.tools.map(tool => <li key={tool.id}><Link href={toolPath(tool.id)} prefetch={false}>
        <span><b>{tool.title}</b><small>{tool.description}</small></span><ChevronRight size={17} aria-hidden="true"/>
      </Link></li>)}</ul>
    </section>)}</div> : <div className="empty-box"><p>No CSV tools are currently available.</p><Link href="/tools" className="button button-outline">Browse all tools</Link></div>}
    {catalog.has("csv-dedupe") && catalog.has("csv-to-json") && <section className={styles.workflow} aria-labelledby="csv-combined"><div><h2 id="csv-combined">Do both in one run</h2><p>Remove duplicate rows and export the result directly to JSON.</p></div><Link href="/workflows/csv-cleanup" className="button button-outline">Clean CSV to JSON</Link></section>}
  </>;
}
