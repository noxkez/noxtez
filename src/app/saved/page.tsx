import Link from "next/link";
import { ChevronRight,Star } from "lucide-react";
import { PersonalSection } from "@/components/discover";


export const metadata = { title:"Saved tools",robots:{index:false,follow:true} };
export default async function SavedPage() {
  return <><nav className="breadcrumbs" aria-label="Breadcrumb"><Link href="/">Workspace</Link><ChevronRight size={14}/><b>Saved tools</b></nav>
    <header className="page-heading"><span className="tool-icon tone-amber"><Star size={24}/></span><h1>Saved tools</h1><p>Favorites and recent runs are stored on this browser.</p></header>
    <PersonalSection full/></>;
}

