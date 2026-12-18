import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { ToolDirectory } from "@/components/discover";
import { ToolIcon } from "@/components/icons";
import { SponsorSlot } from "@/components/sponsor";
import { getCategory } from "@/lib/catalog";


type Props = { params:Promise<{category:string}> };
export async function generateMetadata({ params }:Props):Promise<Metadata> {
  const category = getCategory((await params).category);
  return category ? { title:category.name,description:category.description,alternates:{ canonical:"/categories/"+category.id } } : {};
}
export default async function CategoryPage({ params }:Props) {
  const category = getCategory((await params).category);
  if (!category) notFound();
  return <><nav className="breadcrumbs" aria-label="Breadcrumb"><Link href="/tools">All tools</Link><ChevronRight size={14}/><b>{category.name}</b></nav>
    <header className="page-heading"><span className={"tool-icon tone-"+category.color}><ToolIcon name={category.icon} size={25}/></span><h1>{category.name}</h1><p>{category.description}</p></header>
    {category.id === "data" && <p><Link className="button button-outline" href="/workflows/csv">Find CSV tools by task</Link></p>}
    <ToolDirectory initial={category.id}/><SponsorSlot placement="category"/></>;
}

