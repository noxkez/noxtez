import { SponsorSlot } from "@/components/sponsor";
import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, Grid2X2 } from "lucide-react";
import { ToolDirectory } from "@/components/discover";


export const metadata: Metadata = { title:"All tools", description:"Browse free browser-based utilities by task or category.", alternates:{ canonical:"/tools" } };
export default async function Tools() {
  return <><nav className="breadcrumbs" aria-label="Breadcrumb"><Link href="/">Workspace</Link><ChevronRight size={14}/><b>All tools</b></nav>
    <header className="page-heading"><span className="tool-icon tone-violet"><Grid2X2 size={24}/></span><h1>All tools</h1><p>Search the catalog or explore by category.</p></header>
    <SponsorSlot placement="category"/>
    <ToolDirectory/></>;
}

