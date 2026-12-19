"use client";

import { CoffeeLogo } from "./brand-art";
import { createContext, useId, type RefObject } from "react";
import { uiMessages, type UiLanguage } from "@/lib/ui-language";

export const SupportContext = createContext<{language:UiLanguage;openSupport?:()=>void}>({language:"en"});

export function SupportDialog({href,language,popup,dismiss}:{href:string;language:UiLanguage;popup:RefObject<HTMLDialogElement|null>;dismiss:()=>void}) {
  const id=useId();
  const t=uiMessages[language];
  return <dialog className="support-dialog" ref={popup} lang={language} aria-labelledby={id+"-title"} aria-describedby={id+"-info-first "+id+"-info-second"}
    onClose={dismiss} onClick={event=>{if(event.target===event.currentTarget)event.currentTarget.close();}}>
    <div>
      <h2 id={id+"-title"} lang="en">A note from the creator</h2>
      <p id={id+"-info-first"} className="support-intro" lang="en">I love building whatever comes to my mind - from useful tools and websites to apps and experiments. Some ideas succeed, some don&apos;t, but I enjoy creating and sharing them with everyone.</p>
      <p id={id+"-info-second"} className="support-intro" lang="en">If something I&apos;ve built has helped you, made your day easier, or saved you some time, consider buying me a coffee. Your support helps me keep building more free projects and bringing new ideas to life</p>
      <div className="support-dialog-actions">
        <a className="button button-primary" href={href} target="_blank" rel="noreferrer noopener"><CoffeeLogo/><span>{t.coffee}</span></a>
        <form method="dialog"><button type="submit" className="button button-outline" autoFocus>{t.maybeLater}</button></form>
      </div>
    </div>
  </dialog>;
}
