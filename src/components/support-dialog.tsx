"use client";

import { createContext, useId, type RefObject } from "react";
import { buyMeACoffeeWidgetUrl } from "@/lib/support-link";
import { uiMessages, type UiLanguage } from "@/lib/ui-language";

export const SupportContext = createContext<{language:UiLanguage;openSupport?:()=>void}>({language:"en"});

export function SupportDialog({href,language,popup,active,startCheckout,dismiss}:{href:string;language:UiLanguage;popup:RefObject<HTMLDialogElement|null>;active:boolean;startCheckout:()=>void;dismiss:()=>void}) {
  const id = useId();
  const t = uiMessages[language];
  const widget = buyMeACoffeeWidgetUrl(href);
  return <dialog className="support-dialog" ref={popup} lang={language} aria-labelledby={id+"-title"} aria-describedby={id+"-info"}
      onClose={dismiss} onClick={event=>{ if(event.target===event.currentTarget)event.currentTarget.close(); }}>
      <div>
        <div className="support-dialog-heading">
          <h2 id={id+"-title"}>{t.support}</h2>
          <form method="dialog"><button type="submit" className="button button-outline" autoFocus>{t.maybeLater}</button></form>
        </div>
        <p id={id+"-info"}>{t.supportInfo}</p>
        <section className="support-note" lang="en" aria-labelledby={id+"-note"}>
          <h3 id={id+"-note"}>A note from the creator</h3>
          <p>Thank you so much for supporting me! ❤️ Noxtez is something I'm building with a lot of passion and a simple goal: to make everyday digital tasks easier, more private, and accessible to everyone.</p>
          <p>I'll continue improving Noxtez, adding useful tools, and working towards a better offline experience without compromising your privacy.</p>
          <p>Every coffee, no matter how small, means a lot to me. It gives me the encouragement to keep learning, building, and making things better.</p>
          <p>Thank you for believing in what I'm building and being a part of this journey. ☕</p>
        </section>
        {widget && !active && <button className="button button-primary support-fallback" type="button" onClick={startCheckout}>{t.checkout}</button>}
        <a className="button button-outline support-fallback" href={href} target="_blank" rel="noreferrer noopener">{t.donate}</a>
        {active && widget && <iframe className="support-widget" title="Buy Me a Coffee" src={widget} sandbox="allow-scripts allow-forms allow-same-origin"
          referrerPolicy="no-referrer"/>}
      </div>
    </dialog>;
}
