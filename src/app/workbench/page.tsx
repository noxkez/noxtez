import Link from "next/link";
import { ChevronRight, Workflow } from "lucide-react";
import { FileWorkbench } from "@/components/file-workbench";

export const metadata = {
  title: "Private File Workbench",
  description: "Inspect a file, chain local fixes and conversions, and download the result without uploading the file.",
  alternates: { canonical: "/workbench" },
};

export default function WorkbenchPage() {
  return <>
    <nav className="breadcrumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><ChevronRight size={14} aria-hidden="true"/><b>Workbench</b></nav>
    <header className="page-heading"><span className="tool-icon tone-green"><Workflow size={25} aria-hidden="true"/></span>
      <h1>Private File Workbench</h1>
      <p>Drop a file, see what needs fixing, and chain steps before you export. No account or file uploads.</p>
    </header>
    <FileWorkbench/>
  </>;
}
