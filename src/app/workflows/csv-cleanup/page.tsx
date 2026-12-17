import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight,Workflow } from "lucide-react";
import { ToolWorkspace } from "@/components/tool-workspace";
import { publicCatalog } from "@/server/settings";

export const metadata = { title:"Clean CSV to JSON workflow",description:"Deduplicate CSV rows and convert the result to JSON in one local run.",alternates:{canonical:"/workflows/csv-cleanup"} };
export default async function CsvWorkflow() {
  const tools = await publicCatalog(), clean = tools.find(tool => tool.id === "csv-dedupe");
  if (!clean || !tools.some(tool => tool.id === "csv-to-json")) notFound();
  return <><nav className="breadcrumbs" aria-label="Breadcrumb"><Link href="/">Workspace</Link><ChevronRight size={14}/><b>CSV cleanup workflow</b></nav>
    <header className="page-heading"><span className="tool-icon tone-green"><Workflow size={25}/></span><h1>Clean CSV to JSON</h1><p>Remove duplicate rows and convert the cleaned table into JSON in one run.</p></header>
    <ToolWorkspace tool={{...clean,output:"JSON"}} workflow="csv-cleanup"/>
    <section className="home-section panel info-panel"><h2>Workflow steps</h2><ol className="workflow-steps"><li><Link className="button button-outline action-small" href="/tools/csv-dedupe">Remove duplicate CSV rows</Link></li><li><Link className="button button-outline action-small" href="/tools/csv-to-json">Convert the cleaned CSV to JSON</Link></li></ol><p>CSV formula prefixes are escaped during the cleanup step. Every step runs in the browser.</p></section>
  </>;
}

