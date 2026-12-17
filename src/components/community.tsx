"use client";
import Link from "next/link";
import { Flag, Hash, MessageCircle, Reply, Search, Send, Settings, Shield, UserRound, UserRoundX, X } from "lucide-react";
import { useCallback,useEffect,useRef,useState,type FormEvent,type ReactNode } from "react";
import { openProfile } from "./profile";
import { reactionOptions } from "@/lib/community-public";
import type { Message,Room } from "@/server/community";
import type { Profile } from "@/server/auth";
import { Avatar } from "./avatar";

type Block = { id:string;username:string };
type Overview = { available:boolean; rooms:Room[]; me:Profile|null; blocks?:Block[] };
type History = { messages:Message[]; before:string|null };
const endpoint = "/api/community";
async function json<T>(url:string,options?:RequestInit):Promise<T> {
  const response = await fetch(url,options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Community request failed.");
  return data as T;
}
function MessageText({ text }: { text:string }) {
  const parts:ReactNode[] = [];
  let offset = 0;
  for (const match of text.matchAll(/(^|[^\w])@([a-z][a-z0-9_]{2,23})(?![\w])/giu)) {
    const start = match.index! + match[1].length;
    parts.push(text.slice(offset,start),<Link key={start} href={"/community/profile/"+match[2].toLowerCase()}>@{match[2]}</Link>);
    offset = start + 1 + match[2].length;
  }
  return <p className="chat-message-body">{parts}{text.slice(offset)}</p>;
}
export function Community() {
  const [overview,setOverview] = useState<Overview|null>(null);
  const [room,setRoom] = useState("");
  const [history,setHistory] = useState<History>({ messages:[],before:null });
  const [query,setQuery] = useState("");
  const [search,setSearch] = useState("");
  const [message,setMessage] = useState("");
  const [reply,setReply] = useState<Message|null>(null);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [pending,setPending] = useState(false);
  const [connection,setConnection] = useState<"connecting"|"live"|"reconnecting">("connecting");
  const [unread,setUnread] = useState(false);
  const [older,setOlder] = useState(false);
  const [report,setReport] = useState<Message|null>(null);
  const [block,setBlock] = useState<Message|null>(null);
  const chat = useRef<HTMLDivElement>(null);

  const actionDialog = useRef<HTMLDialogElement>(null);
  const busyLoad = useRef<AbortController|null>(null);

  const loadOverview = useCallback(async () => {
    const info = await json<Overview>(endpoint);
    setOverview(info); setRoom(current => info.rooms.some(room => room.slug === current) ? current : info.rooms[0]?.slug ?? "");
    return info;
  },[]);
  useEffect(() => {
    let valid = true;
    void json<Overview>(endpoint).then(info => {
      if (valid) { setOverview(info); setRoom(info.rooms[0]?.slug ?? ""); }
    }).catch(error => { if (valid) setError(error.message); });
    return () => { valid = false; };
  },[]);
  const load = useCallback(async (before?:string,live = false) => {
    const log = chat.current;
    if (live && log && log.scrollHeight - log.clientHeight - log.scrollTop > 50) { setUnread(true); return; }
    if (!room) return;
    busyLoad.current?.abort();
    const controller = new AbortController();
    busyLoad.current = controller;
    const params = new URLSearchParams({room});
    if (before) params.set("before",before);
    if (search) params.set("q",search);
    try {
      const result = await json<History>(endpoint+"?"+params,{ signal:controller.signal });
      if (controller.signal.aborted) return;
      if (before) {
        const height = log?.scrollHeight ?? 0;
        if (log) requestAnimationFrame(() => { log.scrollTop += log.scrollHeight-height; });
        setHistory(previous => ({ ...result,messages:[...result.messages,...previous.messages] }));
        setOlder(true);
      } else {
        if (live && log && log.scrollHeight-log.clientHeight-log.scrollTop > 50) { setUnread(true);return; }
        setUnread(false);setHistory(result);
        setOlder(false);
        requestAnimationFrame(() => { if (chat.current) chat.current.scrollTop = chat.current.scrollHeight; });
      }
    } catch (error) { if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "Could not load messages."); }
    finally { if (busyLoad.current === controller) busyLoad.current = null; }
  },[room,search]);
  useEffect(() => {
    if (!room) return;
    void load();
    return () => busyLoad.current?.abort();
  },[room,load]);
  useEffect(() => {
    if (!room || older || search) return;
    setConnection("connecting");
    const events = new EventSource(endpoint+"/events?room="+encodeURIComponent(room));
    events.onmessage = () => { setConnection("live"); void load(undefined,true); };
    events.onerror = () => setConnection("reconnecting");
    return () => events.close();
  },[room,older,search,load]);

  useEffect(() => {
    function refresh(event:Event) {
      setNotice((event as CustomEvent<string>).detail);setReply(null);
      void loadOverview().then(() => load()).catch(issue => setError(issue.message));
    }
    window.addEventListener("noxtez:identity",refresh);
    return () => window.removeEventListener("noxtez:identity",refresh);
  },[load,loadOverview]);
  async function action(data:Record<string,unknown>,success = "") {
    setError(""); setNotice(""); setPending(true);
    try {
      await json(endpoint,{ method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({room,...data}) });
      if (success) setNotice(success);
      return true;
    } catch (error) { setError(error instanceof Error ? error.message : "The request failed."); return false; }
    finally { setPending(false); }
  }
  async function send(event:FormEvent) {
    event.preventDefault();
    if (!message.trim() || pending) return;
    if (await action({ action:"send",text:message,reply:reply?.id })) {
      setMessage(""); setReply(null); setSearch(""); setQuery(""); void load();
    }
  }
  const me = overview?.me, activeRoom = overview?.rooms.find(item => item.slug === room);
  const selectable = !!me && !me.suspended;
  if (!overview) return <div className="panel info-panel" role={error ? "alert" : "status"}><p>{error || "Loading public rooms…"}</p>{error && <button className="button button-outline" onClick={() => void loadOverview().catch(issue => setError(issue.message))}>Retry</button>}</div>;
  if (!overview.available) return <div className="panel info-panel"><h2>Community is offline</h2><p>Public rooms are available when the site operator enables community storage.</p></div>;

  return <>
    <div className="community-grid"><aside className="panel room-nav"><div className="panel-header"><h2>Public rooms</h2><MessageCircle size={16}/></div>
      <div className="room-links">{overview.rooms.map(item => <button key={item.slug} aria-pressed={room===item.slug} onClick={() => { setRoom(item.slug); setReply(null); setHistory({messages:[],before:null}); setSearch(""); setQuery(""); setOlder(false); }}><Hash size={16}/><span>{item.title}</span></button>)}</div>
      <label className="mobile-room-select field"><span>Choose a public room</span><select value={room} onChange={event => { setHistory({messages:[],before:null}); setRoom(event.target.value); setReply(null); setSearch(""); setQuery("");setOlder(false); }}><option value="" disabled>Choose a room</option>{overview.rooms.map(item => <option key={item.slug} value={item.slug}>{item.title}</option>)}</select></label>
    </aside>
    <section className="panel chat-panel" aria-label="Room messages">
      <header className="chat-header"><div><h2><Hash size={20}/>{activeRoom?.title ?? "No public room"}</h2><p>{activeRoom?.description}</p></div><button className="button button-outline" onClick={openProfile}>{me ? <Settings size={16}/> : <UserRound size={16}/>} {me ? "My profile" : "Join community"}</button></header>
      {room && <><div className="chat-controls">
        <form className="inline-search" onSubmit={event => { event.preventDefault(); setSearch(query.trim()); }}><button className="icon-button" type="submit" aria-label="Search messages"><Search size={16}/></button><input aria-label="Search messages" placeholder="Search messages…" value={query} maxLength={100} onChange={event => setQuery(event.target.value)}/>{search && <button className="icon-button" type="button" aria-label="Clear search" onClick={() => { setSearch(""); setQuery(""); }}><X size={15}/></button>}</form>
        {!older && !search && <small className={"connection-status " + (connection === "live" ? "is-live" : "")}><span/>{connection === "live" ? "Live" : connection === "connecting" ? "Connecting" : "Reconnecting"}</small>}
      </div>
      <div className="chat-log" ref={chat} tabIndex={0} aria-label="Message history">
        {history.before && <button className="button button-outline action-small" onClick={() => void load(history.before!)}>Load older messages</button>}
        {older && <button className="button button-outline action-small newest" onClick={() => void load()}>Newest messages</button>}
        {history.messages.length === 0 && <div className="chat-empty"><MessageCircle size={35}/><h3>{search ? "No matches" : "Welcome to "+activeRoom?.title}</h3><p>{search ? "Try a shorter phrase." : "Start the conversation in this public room."}</p></div>}
        {history.messages.map(item => <article className="chat-message" key={item.id}>
          <Avatar id={item.author_id} name={item.display_name} theme={item.avatar}/>
          <div className="chat-message-main">
            <div className="chat-byline"><Link href={"/community/profile/"+item.username}><b>{item.display_name}</b> <span>@{item.username}</span></Link><time dateTime={new Date(item.created_at).toISOString()}>{new Intl.DateTimeFormat(undefined,{ dateStyle:"short",timeStyle:"short" }).format(new Date(item.created_at))}</time></div>
            {item.reply_body && <blockquote>{item.reply_name} · {item.reply_body}</blockquote>}
            <MessageText text={item.body}/>
            <div className="chat-message-actions">{(selectable ? reactionOptions : item.reactions.map(item => item.emoji)).map(emoji => {
              const value = item.reactions.find(reaction => reaction.emoji === emoji);
              return <button key={emoji} type="button" disabled={!selectable || pending} aria-label={"React "+emoji} aria-pressed={Boolean(value?.mine)} onClick={async () => { if (await action({ action:"react",message:item.id,emoji })) void load(); }}>{emoji}{value ? " "+value.count : ""}</button>;
            })}{selectable && <button type="button" className="icon-button" aria-label="Reply to message" onClick={() => { setReply(item); document.getElementById("community-message")?.focus(); }}><Reply size={15}/></button>}
            {selectable && item.author_id !== me?.id && <><button className="icon-button" type="button" aria-label="Report message" onClick={() => { setReport(item);setBlock(null);setError("");actionDialog.current?.showModal(); }}><Flag size={14}/></button>
            <button className="icon-button" type="button" aria-label="Block user" onClick={() => { setBlock(item);setReport(null);setError("");actionDialog.current?.showModal(); }}><UserRoundX size={15}/></button></>}</div>
          </div>
        </article>)}
      </div>
      {unread && <button className="button button-outline unread" onClick={() => void load()}>Show latest messages</button>}
      <form className="chat-compose" onSubmit={send}>{reply && <div className="chat-reply"><span>Replying to @{reply.username}</span><button type="button" className="icon-button" aria-label="Cancel reply" onClick={() => setReply(null)}><X size={15}/></button></div>}
        {selectable ? <div><input id="community-message" aria-label="Write a message" placeholder={"Message #"+room} maxLength={1500} value={message} onChange={event => setMessage(event.target.value)}/><button className="button button-primary" type="submit" disabled={!message.trim() || pending}><Send size={16}/> Send</button></div> : <p className="muted small">{me?.suspended ? "Your community identity is suspended." : "Choose a username to participate. Messages are public."}</p>}
        {notice && <p className="muted small" role="status">{notice}</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
      </form></>}
    </section></div>
    <dialog className="action-dialog" ref={actionDialog} aria-labelledby="chat-action-title"><div className="panel-header"><h2 id="chat-action-title">{report ? "Report message" : "Block identity"}</h2><button className="icon-button" aria-label="Close dialog" onClick={() => { actionDialog.current?.close();setError(""); }}><X size={18}/></button></div>
      <form className="stack-form" onSubmit={async event => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const target = report ?? block;
        if (target && await action({ action:report ? "report" : "block",message:target.id,reason:data.get("reason") },report ? "Report sent to moderation." : "Identity blocked.")) {
          actionDialog.current?.close();setReport(null);setBlock(null);
          await loadOverview().then(() => load()).catch(error => setError(error.message));
        }
      }}>
        {report ? <label className="field"><span>What should moderators know?</span><textarea name="reason" required minLength={3} maxLength={240} rows={3}/></label> : <p>Hide @{block?.username}’s messages and reactions while signed in.</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button button-primary" type="submit" disabled={pending}>{report ? "Send report" : "Block identity"}</button>
      </form>
    </dialog>
  </>;
}

