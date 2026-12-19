"use client";

import { CoffeeLogo } from "./brand-art";
import { createContext, useId, type RefObject } from "react";
import { uiMessages, type UiLanguage } from "@/lib/ui-language";

export const SupportContext = createContext<{language:UiLanguage;openSupport?:()=>void}>({language:"en"});

export function SupportDialog({href,language,popup,dismiss}:{href:string;language:UiLanguage;popup:RefObject<HTMLDialogElement|null>;dismiss:()=>void}) {
  const id=useId();
  const t=uiMessages[language];
  return <dialog className="support-dialog" ref={popup} lang={language} aria-labelledby={id+"-title"} aria-describedby={id+"-info"}
    onClose={dismiss} onClick={event=>{if(event.target===event.currentTarget)event.currentTarget.close();}}>
    <div>
      <h2 id={id+"-title"} lang="en">A note from the creator</h2>
      <p id={id+"-info"} className="support-intro" lang="en">Thanks for supporting Noxtez. Every coffee helps me build more private tools that work better offline. ☕</p>
      <div className="support-dialog-actions">
        <a className="button button-primary" href={href} target="_blank" rel="noreferrer noopener"><CoffeeLogo/><span>{t.coffee}</span></a>
        <form method="dialog"><button type="submit" className="button button-outline" autoFocus>{t.maybeLater}</button></form>
      </div>
    </div>
  </dialog>;
}
