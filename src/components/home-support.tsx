"use client";

import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { useContext } from "react";
import { uiMessages } from "@/lib/ui-language";
import { SupportContext } from "./support-dialog";

export function HomeSupport() {
  const {language,openSupport}=useContext(SupportContext);
  const t=uiMessages[language];
  return <div className="home-drop-support" lang={language}>
    <p className="home-drop-privacy"><span className="home-drop-privacy-icon"><ShieldCheck size={24} aria-hidden="true"/></span><strong>{t.homeTrust}</strong></p>
    <div className="home-drop-support-actions">
      {openSupport && <button type="button" className="button button-primary home-coffee-trigger" onClick={openSupport}><img className="coffee-brand-logo" src="/buy-me-a-coffee.svg" width={17} height={24} alt=""/>{t.coffee}</button>}
      <Link href="/contact" className="button button-outline action-small">{t.connect}</Link>
    </div>
  </div>;
}
