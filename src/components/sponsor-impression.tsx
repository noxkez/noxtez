"use client";
import { useEffect,useRef } from "react";
export function SponsorImpression({ id }: { id:string }) {
  const marker = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const element = marker.current?.parentElement;
    if (!element || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= .5) || document.visibilityState !== "visible") return;
      observer.disconnect();
      void fetch("/api/sponsors/"+id,{method:"POST",keepalive:true}).catch(()=>{});
    },{threshold:.5});
    observer.observe(element);
    return () => observer.disconnect();
  },[id]);
  return <span hidden ref={marker}/>;
}

