"use client";

import { createContext, useId, useSyncExternalStore, type RefObject } from "react";
import { buyMeACoffeeWidgetUrl } from "@/lib/support-link";
import { uiMessages, type UiLanguage } from "@/lib/ui-language";

const mobileQuery = "(max-width: 700px), (hover: none) and (pointer: coarse)";
export function mobileSupportLayout() {
  return window.matchMedia(mobileQuery).matches;
}
function watchSupportLayout(change:()=>void) {
  const query = window.matchMedia(mobileQuery);
  query.addEventListener("change",change);
  return ()=>query.removeEventListener("change",change);
}

export const SupportContext = createContext<{language:UiLanguage;openSupport?:()=>void}>({language:"en"});

export function SupportDialog({href,language,popup,active,startCheckout,dismiss}:{href:string;language:UiLanguage;popup:RefObject<HTMLDialogElement|null>;active:boolean;startCheckout:()=>void;dismiss:()=>void}) {
  const id = useId();
  const t = uiMessages[language];
  // Default to the safe, link-only layout until the browser resolves its viewport.
  const mobile = useSyncExternalStore(watchSupportLayout,mobileSupportLayout,()=>true);
  const widget = mobile ? undefined : buyMeACoffeeWidgetUrl(href);
  return <dialog className="support-dialog" ref={popup} lang={language} aria-labelledby={id+"-title"} aria-describedby={id+"-info"}
      onClose={dismiss} onClick={event=>{ if(event.target===event.currentTarget)event.currentTarget.close(); }}>
      <div>
        <h2 id={id+"-title"}>{t.support}</h2>
        <p id={id+"-info"} className="support-intro" lang="en">Thanks for supporting Noxtez. Every coffee helps me build more private tools that work better offline. ☕</p>
        <div className="support-dialog-actions">
          <a className={"button support-fallback "+(mobile?"button-primary":"button-outline")} href={href} target="_blank" rel="noreferrer noopener">{mobile?t.coffee:t.donate}</a>
          {widget && !active && <button className="button button-primary support-fallback" type="button" onClick={()=>{if(!mobileSupportLayout())startCheckout();}}>{t.checkout}</button>}
          <form method="dialog"><button type="submit" className="button button-outline" autoFocus>{t.maybeLater}</button></form>
        </div>
        {!mobile && <details className="support-note" lang="en">
          <summary>A note from the creator</summary>
          <p>Thank you so much for supporting me! ❤️ Noxtez is something I'm building with a lot of passion and a simple goal: to make everyday digital tasks easier, more private, and accessible to everyone.</p>
          <p>I'll continue improving Noxtez, adding useful tools, and working towards a better offline experience without compromising your privacy.</p>
          <p>Every coffee, no matter how small, means a lot to me. It gives me the encouragement to keep learning, building, and making things better.</p>
          <p>Thank you for believing in what I'm building and being a part of this journey. ☕</p>
        </details>}
        {active && widget && <iframe className="support-widget" title="Buy Me a Coffee" src={widget} sandbox="allow-scripts allow-forms allow-same-origin"
          referrerPolicy="no-referrer"/>}
      </div>
    </dialog>;
}
