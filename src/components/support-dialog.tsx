"use client";

import { useId, useRef } from "react";
import { uiMessages, type UiLanguage } from "@/lib/ui-language";

export function SupportDialog({href,language}:{href:string;language:UiLanguage}) {
  const popup = useRef<HTMLDialogElement>(null);
  const id = useId();
  const t = uiMessages[language];
  return <>
    <button className="button button-outline action-small" type="button" onClick={()=>popup.current?.showModal()}>{t.support}</button>
    <dialog className="support-dialog" ref={popup} aria-labelledby={id+"-title"} aria-describedby={id+"-info"}
      onClick={event=>{ if(event.target===event.currentTarget)event.currentTarget.close(); }}>
      <div>
        <h2 id={id+"-title"}>{t.support}</h2>
        <p id={id+"-info"}>{t.supportInfo}</p>
        <div className="support-dialog-actions">
          <form method="dialog"><button type="submit" className="button button-outline" autoFocus>{t.close}</button></form>
          <a className="button button-primary" href={href} rel="noreferrer">{t.donate}</a>
        </div>
      </div>
    </dialog>
  </>;
}
