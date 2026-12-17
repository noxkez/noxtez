import { Studio } from "@/components/studio";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ChevronRight, ShieldCheck } from "lucide-react";
import {fileSize} from "@/lib/files";
import { getCategory,toolPath } from "@/lib/catalog";
import { publicCatalog } from "@/server/settings";
import { ToolIcon } from "@/components/icons";
import { FavoriteButton,ToolWorkspace } from "@/components/tool-workspace";
import { ToolCard } from "@/components/tool-card";
import { SponsorSlot } from "@/components/sponsor";

type Props = { params:Promise<{ slug:string }> };
export async function generateMetadata({ params }:Props): Promise<Metadata> {
  const { slug } = await params;
  const tool = (await publicCatalog()).find(item => item.id === slug);
  return tool ? { ...tool.seo,alternates:{ canonical:toolPath(tool.id) } } : { title:"Tool unavailable", robots:{ index:false,follow:true } };
}
export default async function ToolPage({ params }:Props) {
  const { slug } = await params;
  const tools = await publicCatalog();
  const tool = tools.find(item => item.id === slug);
  if (!tool) notFound();
  const category = getCategory(tool.category)!;
  const schema = { "@context":"https://schema.org","@type":"WebApplication",name:tool.title,description:tool.description,applicationCategory:"UtilitiesApplication",operatingSystem:"Web browser",offers:{"@type":"Offer",price:"0",priceCurrency:"USD"} };
  const input = tool.formats?.join(", ") ?? (tool.studio==="media" ? tool.id==="video-frame" ? "Video" : "Audio" : tool.id==="zip-extract" ? "ZIP" : tool.input==="file" ? "Any file" : tool.input==="text" ? "Text" : "Options");
  const limit = tool.id==="csv-reconciliation" ? "2 CSVs · 1 MB each" : tool.input==="file" ? (tool.multiple ? "Up to "+tool.maxFiles+" files · " : "")+fileSize(tool.maxBytes)+" per file" : null;
  return <div className="tool-page">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html:JSON.stringify(schema).replace(/</g,"\\u003c") }}/>
    <nav className="breadcrumbs" aria-label="Breadcrumb"><Link href="/tools">All tools</Link><ChevronRight size={14}/><Link href={"/categories/"+category.id}>{category.name}</Link><ChevronRight size={14}/><b>{tool.title}</b></nav>
    <header className="page-heading tool-heading">
      <div className="tool-intro"><span className={"tool-icon tone-"+category.color}><ToolIcon name={tool.icon ?? category.icon} size={25}/></span>
        <div><h1>{tool.title}</h1><p>{tool.description}</p></div>
      </div><FavoriteButton id={tool.id}/>
    </header>
    <dl className="tool-facts" aria-label="Tool details">
      <div><dt>Input</dt><dd>{input}</dd></div><div><dt>Output</dt><dd>{tool.output ?? "Text or result table"}</dd></div>
      {limit && <div><dt>Input limit</dt><dd>{limit}</dd></div>}
      <div><dt>Processing</dt><dd><ShieldCheck size={15} aria-hidden="true"/> On this device</dd></div>
    </dl>
    {tool.studio?<Studio tool={tool} key={tool.id}/>:<ToolWorkspace tool={tool} key={tool.id}/>}
    <section className="home-section panel info-panel"><div><h2>How to use {tool.title}</h2><p>{tool.guide}</p></div></section>
    {tools.some(item => tool.related.includes(item.id)) && <section className="home-section"><div className="section-head"><h2>Related tools</h2></div><div className="tool-grid">{tools.filter(item => tool.related.includes(item.id)).map(item => <ToolCard key={item.id} tool={item}/>)}</div></section>}
    <SponsorSlot placement="tool"/>
  </div>;
}

