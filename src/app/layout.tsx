import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/manrope";
import "./style.css";
import "./workspace.css";
import "./studio.css";
import "./refine.css";
import { Shell } from "@/components/shell";
import { brand,siteUrl } from "@/lib/brand";
import { publicCatalog, publicTezSettings } from "@/server/settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  metadataBase:siteUrl,
  title:{ default:brand + " — Your everyday digital toolkit", template:"%s | " + brand },
  description:"Free browser-based PDF, image, code, data and productivity tools in one private workspace.",
  icons:{ icon:"/icon.svg" },
  openGraph:{ type:"website",siteName:brand }
};
const theme = "try{document.documentElement.dataset.theme=localStorage.getItem('noxtez:theme')||'system'}catch{}";
export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [tools,tez] = await Promise.all([publicCatalog(),publicTezSettings()]);
  return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html:theme }}/></head><body><Shell enabledIds={tools.map(tool => tool.id)} brand={brand} tezEnabled={tez.enabled}>{children}</Shell></body></html>;
}

