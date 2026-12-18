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
    <p><ShieldCheck size={16} aria-hidden="true"/>{t.homeTrust}</p>
    <div className="home-drop-support-actions">
      {openSupport && <button type="button" className="button button-outline action-small" onClick={openSupport}>{t.coffee}</button>}
      <Link href="/contact" className="button button-outline action-small">{t.connect}</Link>
    </div>
  </div>;
}
