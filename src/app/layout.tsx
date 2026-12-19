import type { Metadata } from "next";
import { cookies } from "next/headers";
import { normalizedUiLanguage, uiLanguageCookie } from "@/lib/ui-language";
import { configuredBuyMeACoffeeUrl } from "@/lib/support-link";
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
  manifest:"/manifest.webmanifest",
  icons:{ icon:"/icon.svg", apple:"/app-icon-192.png" },
  openGraph:{ type:"website",siteName:brand }
};
const theme = "try{document.documentElement.dataset.theme=localStorage.getItem('noxtez:theme')||'system'}catch{}";
export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [tools,tez,cookieStore] = await Promise.all([publicCatalog(),publicTezSettings(),cookies()]);
  const language = normalizedUiLanguage(cookieStore.get(uiLanguageCookie)?.value);
  return <html lang={language} suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html:theme }}/></head><body><Shell enabledIds={tools.map(tool => tool.id)} brand={brand} tezEnabled={tez.enabled} initialLanguage={language} supportUrl={configuredBuyMeACoffeeUrl(process.env.BUY_ME_A_COFFEE_URL)}>{children}</Shell></body></html>;
}

