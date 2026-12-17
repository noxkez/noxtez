import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { notFound } from "next/navigation";
import { Tez } from "@/components/tez";
import { publicTezSettings } from "@/server/settings";

export const metadata = { title:"Tez assistant",description:"Find the right Noxtez tool and get step-by-step guidance.",alternates:{canonical:"/tez"} };
export default async function TezPage() {
  const settings = await publicTezSettings();
  if (!settings.enabled) notFound();
  return <><nav className="breadcrumbs" aria-label="Breadcrumb"><Link href="/">Workspace</Link><ChevronRight size={14}/><b>Tez assistant</b></nav>
    <Tez initial={settings}/></>;
}

