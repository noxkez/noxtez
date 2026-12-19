"use client";

import { CatalogContext } from "./catalog-context";
import { ProfileSettings } from "./profile";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname,useRouter } from "next/navigation";
import { Clock,Coffee,Settings2,Grid2X2, House, Menu, MessagesSquare, Moon, PanelLeftClose, PanelLeftOpen, Search, Sparkles, Star, Sun, Monitor, Workflow, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { navigationCategories, searchTools, toolPath,tools as registry } from "@/lib/catalog";
import { Mark, ToolIcon } from "./icons";
import { languages, normalizedUiLanguage, uiLanguageCookie, uiMessages, type UiLanguage } from "@/lib/ui-language";
import { mobileSupportLayout, SupportContext, SupportDialog } from "./support-dialog";
import { postponeSupportReminder, useSupportReminder } from "@/lib/support-reminder";

const Tez = dynamic(() => import("./tez").then(module => module.Tez),{ loading: () => <p className="muted inset">Opening Tez…</p> });
const mainNav = [
  { href:"/", label:"home" as const, icon:House },
  { href:"/tools", label:"tools" as const, icon:Grid2X2 },
  { href:"/workbench", label:"workbench" as const, icon:Workflow },
  { href:"/recent", label:"recent" as const, icon:Clock },
  { href:"/saved", label:"saved" as const, icon:Star }
];
export const openSearch = () => window.dispatchEvent(new Event("noxtez:search"));

export function Shell({ children, enabledIds, brand, tezEnabled, initialLanguage, supportUrl }: { children:ReactNode; enabledIds:string[]; brand:string; tezEnabled:boolean; initialLanguage:UiLanguage; supportUrl?:string }) {
  const tools = useMemo(() => { const enabled = new Set(enabledIds);return registry.filter(tool => enabled.has(tool.id)); },[enabledIds]);
  const [language,setLanguage] = useState(initialLanguage);
  const t = uiMessages[language];
  const searchLabel = t.search.replace("{count}",new Intl.NumberFormat(language,{useGrouping:language!=="en"}).format(tools.length));
  function chooseLanguage(input:string) {
    const next=normalizedUiLanguage(input);
    setLanguage(next);
    document.documentElement.lang=next;
    document.cookie=uiLanguageCookie+"="+next+"; Path=/; Max-Age=31536000; SameSite=Lax"+(location.protocol==="https:"?"; Secure":"");
  }
  const path = usePathname();
  const router = useRouter();
  const [collapsed, collapse] = useState(false);
  const [theme, setTheme] = useState("system");
  const supportDialog = useRef<HTMLDialogElement>(null);
  const [supportOpen,setSupportOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const supportReturn = useRef<HTMLElement|null>(null);
  const menu = useRef<HTMLDialogElement>(null);
  const showSupport = useCallback((checkout:boolean) => {
    const dialog = supportDialog.current;
    if (!dialog || dialog.open) return;
    if (menu.current?.open) {
      menu.current.close();
      supportReturn.current = menuButton.current;
      menuButton.current?.focus();
    } else {
      supportReturn.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    dialog.showModal();
    setSupportOpen(checkout && !mobileSupportLayout());
    if(checkout)postponeSupportReminder();
  },[]);
  const showReminder = useCallback(()=>showSupport(false),[showSupport]);
  useSupportReminder(!!supportUrl,path,showReminder);
  const openSupport = supportUrl ? () => showSupport(true) : undefined;
  const search = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDialogElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const [query,setQuery] = useState("");
  const [panelOpen,setPanelOpen] = useState(false);
  const results = searchTools(query, tools, 8);
  useEffect(() => {
    const show = () => { search.current?.showModal(); searchInput.current?.focus(); };
    const keys = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); if (!search.current?.open) show(); }
    };
    window.addEventListener("keydown",keys);
    window.addEventListener("noxtez:search",show);
    return () => { window.removeEventListener("keydown",keys); window.removeEventListener("noxtez:search",show); };
  },[]);
  useEffect(() => {
    const sync=()=>{try{document.documentElement.dataset.motion=localStorage.getItem("noxtez:motion")||"0";document.documentElement.dataset.large=localStorage.getItem("noxtez:large")||"0";setTheme(document.documentElement.dataset.theme || "system");
    collapse(localStorage.getItem("noxtez:collapsed") === "1"); } catch { }};
    sync();window.addEventListener("noxtez:prefs",sync);return ()=>window.removeEventListener("noxtez:prefs",sync);
  },[]);
  useEffect(() => {
    if(path.startsWith("/tools/"))window.scrollTo({top:0,behavior:"instant"});
    search.current?.close();
    menu.current?.close();
    panel.current?.close();
    supportDialog.current?.close();
  },[path]);

  function chooseTheme(next: string) {
    setTheme(next); document.documentElement.dataset.theme = next;
    try { localStorage.setItem("noxtez:theme",next);window.dispatchEvent(new Event("noxtez:prefs")); } catch { }
  }
  function toggleSidebar() {
    collapse(!collapsed);
    try { localStorage.setItem("noxtez:collapsed",collapsed ? "0" : "1");window.dispatchEvent(new Event("noxtez:prefs")); } catch { }
  }
  function navContent() {
    return <>
      <div className="nav-group">
        <span className="nav-label">{t.workspace}</span>
        {mainNav.map(({ href,label,icon:Icon }) => <Link className={"nav-link " + (path === href ? "selected" : "")} href={href} key={href} title={label === "workbench" ? "Workbench" : t[label]} aria-current={path === href ? "page" : undefined}><Icon size={18} aria-hidden="true"/><span>{label === "workbench" ? "Workbench" : t[label]}</span></Link>)}
        <Link className={"nav-link " + (path.startsWith("/community") ? "selected" : "")} href="/community" title={t.community}><MessagesSquare size={18}/><span>{t.community}</span></Link>
        <Link href="/settings" className={"nav-link "+(path==="/settings"?"selected":"")} title={t.settings}><Settings2 size={18}/><span>{t.settings}</span></Link>
        {openSupport && <button className="nav-link coffee-nav" type="button" aria-label={t.coffee} title={t.coffee} onClick={openSupport}><Coffee size={18} aria-hidden="true"/><span>{t.coffee}</span></button>}
      </div>
      <div className="nav-group nav-categories">
        <span className="nav-label">{t.categories}</span>
        {navigationCategories.filter(category => tools.some(tool => tool.category === category.id)).map(category => <Link prefetch={false} className={"nav-link nav-"+category.color+" " + (path === "/categories/" + category.id ? "selected" : "")} key={category.id} href={"/categories/" + category.id} title={category.name} aria-current={path === "/categories/" + category.id ? "page" : undefined}><ToolIcon name={category.icon} size={17}/><span>{category.name}</span><small className="nav-count">{tools.filter(t=>t.category===category.id).length}</small></Link>)}
      </div>

    </>;
  }
  const dark = theme==="dark" || theme==="system" && typeof window!=="undefined" && matchMedia("(prefers-color-scheme: dark)").matches;
  return <CatalogContext.Provider value={tools}><SupportContext.Provider value={{language,openSupport}}><div className={"shell " + (path === "/community" ? "chat-shell " : "") + (collapsed ? "is-collapsed" : "")}>
    <a className="skip-link" href="#main">{t.skip}</a>
    <aside className="sidebar" aria-label="Sidebar">
      <div className="brand-row"><Link className="wordmark" href="/" aria-label={brand + " home"}><Mark/><span>{brand}</span></Link><button className="icon-button collapse-button" onClick={toggleSidebar} title={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>{collapsed ? <PanelLeftOpen size={17}/> : <PanelLeftClose size={17}/>}</button></div>
      <nav aria-label="Primary navigation">{navContent()}</nav>
      {tezEnabled && <Link href="/tez" className="side-tez" title="Ask Tez"><Mark assistant/><span><b>Meet Tez</b><small>Your tool assistant</small></span></Link>}
    </aside>
    <header className="topbar">
      <button className="icon-button mobile-menu" ref={menuButton} aria-label="Open navigation" onClick={() => menu.current?.showModal()}><Menu size={22}/></button>
      <Link className="wordmark mobile-brand" href="/" aria-label={brand + " home"}><Mark/><span>{brand}</span></Link>
      <div className="global-search-wrap"><button className="global-search" onClick={openSearch} aria-label={searchLabel}><Search size={18}/><span>{searchLabel}</span></button><kbd className="global-shortcut" aria-hidden="true">Ctrl K</kbd></div>
      <div className="top-actions">
        {openSupport && <button className="button button-primary coffee-top" type="button" aria-label={t.coffee} title={t.coffee} onClick={openSupport}><img className="coffee-brand-logo" src="/buy-me-a-coffee.svg" width={18} height={25} alt=""/><span>{t.coffee}</span></button>}
        {tezEnabled && <button className="ask-tez" aria-label="Ask Tez" onClick={() => {
          if (window.matchMedia("(max-width: 700px)").matches) router.push("/tez");
          else { setPanelOpen(true); panel.current?.showModal(); }
        }}><Sparkles size={17}/><span>Ask Tez</span></button>}
        <button className="icon-button theme-toggle" aria-label="Toggle dark mode" onClick={()=>chooseTheme(dark?"light":"dark")}><Moon size={19}/><Sun size={19}/></button>
        <ProfileSettings/>
      </div>
    </header>
    <div className="workspace"><main id="main" lang="en" tabIndex={-1}>{children}</main>
      <footer className="site-footer"><Link className="wordmark" href="/"><Mark/><span>{brand}</span></Link><nav aria-label="Site information"><Link href="/about">{t.about}</Link><Link href="/privacy">{t.privacy}</Link><Link href="/terms">{t.terms}</Link><Link href="/contact">{t.contact}</Link></nav><label className="footer-language">{t.language}<select aria-label={t.language} value={language} onChange={event=>chooseLanguage(event.target.value)}>{Object.entries(languages).map(([code,name])=><option value={code} lang={code} key={code}>{name}</option>)}</select></label>{openSupport && <button className="button button-outline action-small" type="button" onClick={openSupport}>{t.support}</button>}<small>© {new Date().getFullYear()} {brand}</small></footer>
    </div>
    <dialog className="search-dialog" ref={search} onClick={event => { if (event.target === search.current) search.current.close(); }} aria-label="Search tools">
      <div className="dialog-body"><div className="search-input"><Search size={22}/><input id="search-label" ref={searchInput} aria-label="Find tools" placeholder="Find a tool by name or task…" value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === "Enter" && results.length) { search.current?.close(); router.push(toolPath(results[0].id)); setQuery(""); } }}/><button className="icon-button" aria-label="Close search" onClick={() => search.current?.close()}><X size={19}/></button></div>
      <div className="search-results">{results.length === 0 ? <p className="muted inset">No tools match “{query}”.</p> : results.map(tool => <Link href={toolPath(tool.id)} key={tool.id} onClick={() => { search.current?.close(); setQuery(""); }}><ToolIcon name={tool.icon ?? "grid"}/><span><b>{tool.title}</b><small>{tool.description}</small></span></Link>)}</div></div>
    </dialog>
    <dialog className="mobile-drawer" ref={menu} aria-labelledby="mobile-nav-title" onClick={event => { if (event.target === menu.current) menu.current.close(); }}><div className="drawer-body"><div className="brand-row"><span className="wordmark" id="mobile-nav-title"><Mark/><span>{brand}</span></span><button className="icon-button" onClick={() => menu.current?.close()} aria-label="Close navigation"><X size={20}/></button></div><nav aria-label="Mobile navigation">{navContent()}</nav></div></dialog>
    {tezEnabled && <dialog className="tez-drawer" ref={panel} onClose={() => setPanelOpen(false)} aria-label="Tez assistant" onClick={event => { if (event.target === panel.current) panel.current.close(); }}>
      <div className="tez-drawer-body"><header><Link href="/tez" className="button button-outline action-small" onClick={() => panel.current?.close()}>Open full page </Link><button className="icon-button" onClick={() => panel.current?.close()} aria-label="Close Tez"><X size={20}/></button></header>{panelOpen && <Tez compact/>}</div>
    </dialog>}
    {supportUrl && <SupportDialog href={supportUrl} language={language} popup={supportDialog} active={supportOpen} startCheckout={()=>setSupportOpen(true)} dismiss={()=>{
      setSupportOpen(false);
      if (supportReturn.current?.isConnected) supportReturn.current.focus({preventScroll:true});
      supportReturn.current = null;
    }}/>}
  </div></SupportContext.Provider></CatalogContext.Provider>;
}

