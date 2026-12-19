"use client";
import Link from "next/link";
import { Send, Clipboard, RefreshCw, ShieldCheck, Sparkles, Square, X } from "lucide-react";
import { useEffect,useId,useRef,useState,type ReactNode } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import Prism from "prismjs";
import "prismjs/components/prism-bash";
import "prismjs/components/prism-json";
import "prismjs/components/prism-python";
import "prismjs/components/prism-typescript";
import { toolReply,type Recommendation,type TezReply } from "@/lib/tez-search";
import { useCatalog } from "./catalog-context";
import { Mark } from "./icons";

export type TezPublicSettings = { enabled:boolean;general:boolean;prompts:string[] };
type Mode = "tool"|"general";
type Turn = { role:"user"|"assistant";content:string;source?:TezReply["source"];recommendations?:Recommendation[] };
const defaultSettings:TezPublicSettings = { enabled:true,general:false,prompts:["Merge several PDFs","Convert JSON to CSV","Calculate my profit margin","Resize an image"] };
function highlighted(tokens:(string|Prism.Token)[]):ReactNode {
  return tokens.map((token,index) => {
    if (typeof token === "string") return token;
    const children = typeof token.content === "string" ? token.content :
      highlighted(Array.isArray(token.content) ? token.content : [token.content]);
    return <span key={index} className={"syntax-"+token.type}>{children}</span>;
  });
}
function SafeMarkdown({ text }: { text:string }) {
  return <div className="tez-markdown"><Markdown skipHtml remarkPlugins={[remarkGfm]} disallowedElements={["img","input"]} unwrapDisallowed components={{
    a:({children}) => <span>{children}</span>,
    code:({ children,className }) => {
      const language = className?.match(/language-([\w-]+)/u)?.[1] ?? "";
      const grammar = Object.hasOwn(Prism.languages,language) ? Prism.languages[language] : undefined;
      return <code className={className}>{grammar && typeof children === "string" && children.length <= 10_000 ? highlighted(Prism.tokenize(children,grammar)) : children}</code>;
    }
  }}>{text}</Markdown></div>;
}
export function Tez({ compact = false,initial,activePanel=true }: { compact?:boolean;initial?:TezPublicSettings;activePanel?:boolean }) {
  const catalog=useCatalog();
  const heading=useId();
  const [settings,setSettings] = useState(initial ?? defaultSettings);
  const [mode,setMode] = useState<Mode>("tool");
  const [text,setText] = useState("");
  const [turns,setTurns] = useState<Turn[]>([]);
  const [pending,setPending] = useState(false);
  const [notice,setNotice] = useState("");
  const active = useRef<AbortController | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (initial) return;
    const controller = new AbortController();
    void fetch("/api/tez",{signal:controller.signal}).then(async result => {
      if (!result.ok) throw new Error();
      setSettings(await result.json() as TezPublicSettings);
    }).catch(() => { if (!controller.signal.aborted) setNotice("Could not check Tez settings. Try again shortly."); });
    return () => controller.abort();
  },[initial]);
  useEffect(() => () => active.current?.abort(),[]);
  useEffect(() => { if(!activePanel)active.current?.abort(); },[activePanel]);
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  },[turns,pending]);

  async function ask(next:Turn[],chosenMode = mode) {
    if (active.current || !settings.enabled) return;
    // Quick chat only uses the already-authorized catalog from the host page.
    // No question, conversation, or file leaves the browser in this mode.
    if(compact&&chosenMode==="tool"){
      const question=next.at(-1)?.content??"";
      const previous=next.slice(0,-1).reverse().find(turn=>turn.role==="user")?.content;
      const answer:TezReply=toolReply(question,catalog,previous)??{source:"unavailable",text:"I can help find and explain Noxtez tools. Try naming a task or file type, such as merging PDFs or converting CSV to JSON.",recommendations:[]};
      setNotice("");
      setTurns([...next,{role:"assistant",content:answer.text,source:answer.source,recommendations:answer.recommendations}]);
      return;
    }
    const controller = new AbortController();
    active.current = controller; setPending(true); setNotice("");
    setTurns(next);
    const context:Turn[] = [];
    let chars = 0;
    for (const turn of [...next].reverse()) {
      if (!turn.content.trim()) continue;
      const clipped = turn.content.slice(0,2200);
      if (context.length >= 12 || chars + clipped.length > 8500) break;
      chars += clipped.length;
      context.unshift({ role:turn.role,content:clipped });
    }
    const update = (answer:Turn) => setTurns([...next,answer]);
    let accumulated = "";
    try {
      const result = await fetch("/api/tez",{ method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({ mode:chosenMode,turns:context }),signal:controller.signal });
      if (!result.ok) {
        const data = await result.json() as {error?:string};
        throw new Error(data.error ?? "Tez could not answer. Try again.");
      }
      if (!result.headers.get("content-type")?.includes("application/x-ndjson")) {
        const data = await result.json() as TezReply;
        update({ role:"assistant",content:data.text,source:data.source,recommendations:data.recommendations });
        return;
      }
      const reader = result.body?.getReader();
      if (!reader) throw new Error("The response stream could not start.");
      const decoder = new TextDecoder();
      let buffer = "";
      try {
        for (;;) {
          const part = await reader.read();
          if (part.done) break;
          buffer += decoder.decode(part.value,{stream:true});
          let newline:number;
          while ((newline = buffer.indexOf("\n")) >= 0) {
            const line = buffer.slice(0,newline); buffer = buffer.slice(newline+1);
            if (!line) continue;
            const event = JSON.parse(line) as {type:string;text?:string};
            if (event.type === "error") throw new Error(event.text);
            if (event.type === "delta" && event.text) { accumulated += event.text; update({ role:"assistant",content:accumulated,source:"provider" }); }
          }
        }
      } finally { await reader.cancel().catch(()=>{}); reader.releaseLock(); }
      if (!accumulated) throw new Error("Tez received an empty response.");
    } catch (error) {
      if (controller.signal.aborted) setNotice("Response stopped.");
      else setNotice(error instanceof Error && error.message !== "Failed to fetch" ? error.message : "Connection lost. Try again.");
    } finally {
      active.current = null;
      setPending(false);
    }
  }
  function send(message:string) {
    const content = message.trim();
    if (!content || pending) return;
    setText("");
    void ask([...turns,{ role:"user",content }]);
  }
  function retry() {
    const index = turns.map(turn => turn.role).lastIndexOf("user");
    if (index >= 0) void ask(turns.slice(0,index+1));
  }
  async function copy(content:string) {
    try { await navigator.clipboard.writeText(content); setNotice("Response copied."); }
    catch { setNotice("Clipboard unavailable. Select the response to copy it."); }
  }
  const clearChat=turns.length>0&&<button type="button" className="button button-outline action-small" disabled={pending} onClick={() => { setTurns([]); setNotice(""); input.current?.focus(); }}><X size={15}/> Clear chat</button>;
  return <section className={"tez-app panel " + (compact ? "compact" : "")} aria-labelledby={compact?undefined:heading} aria-label={compact?"Conversation with Tez":undefined}>
    {compact?null:<header className="tez-header"><Mark assistant/><div><h1 id={heading}>Tez</h1><p>Noxtez assistant</p></div>{clearChat}</header>}
    {settings.general && <div className="tez-modes" role="group" aria-label="Assistant mode">
      <button className="button button-outline" aria-pressed={mode==="tool"} disabled={pending} onClick={() => setMode("tool")}>Tool guidance</button>
      <button className="button button-outline" aria-pressed={mode==="general"} disabled={pending} onClick={() => setMode("general")}>General AI</button>
    </div>}
    <div className="tez-conversations" ref={list} aria-label="Conversation" role="log" aria-live="polite" tabIndex={turns.length ? 0 : -1}>
      {!settings.enabled ? <p className="inset muted">Tez is currently disabled.</p> : turns.length === 0 ? <div className="tez-welcome"><Mark assistant/><h2>What are you working on?</h2><p>Ask about a task, a file format or the best tool for your workflow.</p>
        <div className="tez-suggestions">{settings.prompts.map(prompt => <button onClick={() => send(prompt)} key={prompt}><Sparkles size={16}/><span>{prompt}</span></button>)}</div>
      </div> : turns.map((turn,index) => turn.role === "user" ? <div className="tez-user" key={index}><p>{turn.content}</p></div> :
        <article className="tez-answer" key={index}><Mark assistant/><div>
          <small className="tez-source">{turn.source === "provider" ? "Model-generated answer" : turn.source === "registry" ? "Verified tool catalog" : "Tool guidance"}</small>
          <SafeMarkdown text={turn.content}/>
          {!!turn.recommendations?.length && <div className="tez-recommendations">{turn.recommendations.map(tool => <Link key={tool.id} href={tool.url}><span><b>{tool.title}</b><small>{tool.description}</small></span></Link>)}</div>}
          <button className="icon-button" type="button" onClick={() => void copy(turn.content)} aria-label="Copy response"><Clipboard size={16}/></button>
        </div></article>)}
      {pending && <p className="tez-loading" role="status"><Sparkles size={15}/> {mode === "general" ? "Generating response…" : "Checking the catalog…"}</p>}
    </div>
    <div className="tez-compose">
      {notice && <p className="small muted" role="status">{notice}</p>}
      <form onSubmit={event => { event.preventDefault(); send(text); }}>
        <textarea ref={input} aria-label="Message Tez" value={text} maxLength={2200} rows={2} placeholder={mode === "general" ? "Ask a general question…" : "Ask Tez about a tool…"} onChange={event => setText(event.target.value)} onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send(text); } }} disabled={!settings.enabled}/>
        {pending ? <button type="button" className="button button-primary" aria-label="Stop generation" onClick={() => active.current?.abort()}><Square size={16}/></button>
          : <button type="submit" className="button button-primary" disabled={!settings.enabled || !text.trim()} aria-label="Send message"><Send size={18}/></button>}
      </form>
      <div className="tez-compose-meta"><span><ShieldCheck size={14}/>{mode === "general" ? "Conversation text is sent to the configured model provider." : compact ? "Tool chat stays in this browser." : "Tool guidance uses the Noxtez catalog. Files stay on your device."}</span>
        {compact&&clearChat}
        {turns.length > 0 && !pending && <button className="button button-outline action-small" onClick={retry}><RefreshCw size={14}/> Regenerate</button>}
      </div>
    </div>
  </section>;
}

