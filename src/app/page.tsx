import {RecentPanel} from "@/components/preferences";
import Link from "next/link";
import { MessagesSquare,Workflow } from "lucide-react";
import { CategoryGrid, UniversalDrop } from "@/components/discover";
import { HomeSupport } from "@/components/home-support";
import { QuickTools } from "@/components/quick-tools";
import { SponsorBoardView } from "@/components/sponsor";
import { publicBoard } from "@/server/sponsors";
import { publicCatalog, featuredTools } from "@/server/settings";

export default async function Home() {
  const [tools,featured,board] = await Promise.all([publicCatalog(),featuredTools(),publicBoard()]);
  return <div className="home-stage tool-home-stage">
    <div className="home-file-region"><HomeSupport/><UniversalDrop/></div>
    <SponsorBoardView {...board}/>
    <div className="tool-home-main tool-home-secondary">
      <QuickTools featured={featured.map(t=>t.id)}/>
      <RecentPanel/>
      <section className="home-section" aria-labelledby="categories-title">
        <div className="section-head"><h2 id="categories-title">Browse by category</h2></div>
        <CategoryGrid/>
      </section>
      <section className="home-section supplemental" aria-label="Workflows and community">
        {tools.some(tool => tool.id === "csv-dedupe") && tools.some(tool => tool.id === "csv-to-json") && <Link href="/workflows/csv-cleanup" className="info-card"><span className="tool-icon tone-green"><Workflow size={22}/></span><h2>Clean CSV to JSON</h2><p>Remove duplicate rows and convert a spreadsheet into JSON in one run.</p></Link>}
        <Link href="/community" className="info-card"><span className="tool-icon tone-blue"><MessagesSquare size={22}/></span><h2>Community rooms</h2><p>Share a workflow, ask a question or request a new tool.</p></Link>
      </section>
    </div>
    <section className="home-mobile-categories" aria-labelledby="mobile-categories-title">
      <div className="home-mobile-category-heading">
        <h2 id="mobile-categories-title">Browse by category</h2>
        <Link href="/tools" className="button button-outline">Browse all tools</Link>
      </div>
      <CategoryGrid/>
    </section>
  </div>;
}
