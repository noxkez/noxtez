"use client";
import { useCallback,useEffect,useRef,useState,type FormEvent } from "react";
import { Upload, UserRound, Settings2, X, Trash2 } from "lucide-react";
import { avatarColors } from "@/lib/community-public";
import { clearLocal } from "@/lib/local-files";
import { clearPersonal } from "@/lib/personal";
import type { Profile } from "@/server/auth";
import { Avatar } from "./avatar";
type Block = { id:string;username:string };

type Overview = { available:boolean;me:Profile|null;blocks?:Block[] };
const endpoint = "/api/community";
async function json<T>(url:string,options?:RequestInit):Promise<T> {
  const response = await fetch(url,options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Community request failed.");
  return data as T;
}

async function picture(file:File) {
  if (!["image/jpeg","image/png","image/webp"].includes(file.type) || !file.size || file.size > 2_000_000) throw new Error("Choose a PNG, JPEG or WebP image under 2 MB.");
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext("2d");
    if (!ctx || bitmap.width * bitmap.height > 24_000_000) throw new Error("The picture dimensions are too large.");
    const size = Math.min(bitmap.width,bitmap.height);
    ctx.fillStyle = "#fff"; ctx.fillRect(0,0,128,128);
    ctx.drawImage(bitmap,(bitmap.width-size)/2,(bitmap.height-size)/2,size,size,0,0,128,128);
    return canvas.toDataURL("image/jpeg",.76);
  } finally { bitmap.close(); }
}

export function openProfile() { window.dispatchEvent(new Event("noxtez:profile")); }
export function ProfileSettings() {
  const [overview,setOverview] = useState<Overview|null>(null);
  const [settings,setSettings] = useState(false);
  const [confirmClear,setConfirmClear] = useState(false);
  const photo = useRef<HTMLInputElement>(null);
  const [error,setError] = useState("");

  const [pending,setPending] = useState(false);

  const [deleteOpen,setDeleteOpen] = useState(false);
  const [draft,setDraft] = useState({ username:"",display_name:"",bio:"",avatar:"violet" });

  const identity = useRef<HTMLDialogElement>(null);
  const me = overview?.me;
  const loadOverview = useCallback(async () => {
    const info = await json<Overview>(endpoint+"?profile=1");
    setOverview(info);return info;
  },[]);
  useEffect(() => { void loadOverview().catch(() => {}); },[loadOverview]);
  function changed(message:string) {window.dispatchEvent(new CustomEvent("noxtez:identity",{detail:message}));}
  useEffect(() => {
    function open() {
      setError("");  setDeleteOpen(false); setConfirmClear(false);setSettings(false);
      setDraft(me ? {username:me.username,display_name:me.display_name,bio:me.bio,avatar:me.avatar} : {username:"",display_name:"",bio:"",avatar:"violet"});
      identity.current?.showModal();
      if (!overview) void loadOverview().then(({me})=>{ if(me && identity.current?.open) setDraft({username:me.username,display_name:me.display_name,bio:me.bio,avatar:me.avatar}); }).catch(() => setError("Profile service unavailable. Try again."));
    }
    window.addEventListener("noxtez:profile",open);
    return () => window.removeEventListener("noxtez:profile",open);
  },[overview,me,loadOverview]);
  async function action(data:Record<string,unknown>,success = "") {
    setError("");  setPending(true);
    try {
      await json(endpoint,{ method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({room:"general",...data}) });
      changed(success);
      return true;
    } catch (error) { setError(error instanceof Error ? error.message : "The request failed."); return false; }
    finally { setPending(false); }
  }

  async function submitIdentity(event:FormEvent) {
    event.preventDefault();
    const me = overview?.me;
    const data = deleteOpen && me ? { action:"delete",username:new FormData(event.currentTarget as HTMLFormElement).get("confirm_username") } :
      { ...draft,display_name:draft.display_name || draft.username,action:me ? "edit" : "create" };
    if (await action(data,deleteOpen ? "Your community identity was deleted." : me ? "Profile saved." : "Community identity created.")) {
      identity.current?.close();
      await loadOverview().catch(error => setError(error.message));
    }
  }

  return <><button className="profile-trigger" aria-label="Profile and settings" title="Profile and settings" onClick={openProfile}>{me ? <Avatar id={me.id} name={me.display_name} theme={me.avatar}/> : <UserRound size={21}/>}</button>
    <dialog className="action-dialog profile-dialog" ref={identity} onClose={() => { setError(""); setDraft({ username:"",display_name:"",bio:"",avatar:"violet" }); }} aria-labelledby="identity-title"><div className="panel-header"><h2 id="identity-title">{deleteOpen ? "Delete your identity" : settings ? "Data settings" : "Profile"}</h2><button className="icon-button" aria-label="Close profile" onClick={() => { identity.current?.close(); setError(""); }}><X size={18}/></button></div>
      {!deleteOpen && <div className="profile-tabs"><button aria-pressed={!settings} onClick={() => setSettings(false)}><UserRound size={16}/> Profile</button><button aria-pressed={settings} onClick={() => setSettings(true)}><Settings2 size={16}/> Data settings</button></div>}
{settings ? <section className="stack-form"><h3>On this browser</h3><p className="muted">Clear saved tools, recent activity, preferences and your active workspace. Your community profile is managed separately.</p>
{confirmClear ? <div className="processor-actions"><button className="button destructive" onClick={async () => { try{ await clearLocal(); clearPersonal(); window.location.reload(); }catch{setError("Could not clear data in this browser.");} }}>Confirm clear</button><button className="button button-outline" onClick={() => setConfirmClear(false)}>Cancel</button></div> : <button className="button button-outline" onClick={() => setConfirmClear(true)}><Trash2 size={16}/> Clear browser data</button>}
{me && <><h3>Community account</h3><p>Remove your public profile, messages, reactions and blocks.</p><button className="button destructive" onClick={() => { setSettings(false);setDeleteOpen(true); }}>Delete account and posts</button></>}</section> :
!overview || !overview.available ? <p className="inset" role="status">{error || (overview ? "Community profiles are offline." : "Loading profile…")}</p> : <form className="stack-form" onSubmit={submitIdentity}>
        {deleteOpen ? <><p>This removes your profile, messages, and reactions from the live community. Enter @{me?.username} without the @ to confirm.</p><label className="field"><span>Confirm username</span><input name="confirm_username" required autoComplete="off"/></label></> : <>
          <div className="profile-preview"><Avatar name={draft.display_name || draft.username || "?"} theme={draft.avatar}/><div><h3>{draft.display_name || draft.username || "Set up profile"}</h3><p>{draft.username ? "@"+draft.username : "Community profile"}</p></div></div>
          <p className="muted small">{me ? "Your display name, avatar, and bio are public." : "Your session is stored in this browser. Clearing site cookies or letting the session expire can permanently remove your access."}</p>
          <div className="field-grid"><label className="field"><span>Username</span><input aria-label="Username" value={draft.username} minLength={3} maxLength={24} pattern="[A-Za-z][A-Za-z0-9_]{2,23}" required onChange={event => setDraft({...draft,username:event.target.value})}/></label>
          <label className="field"><span>Display name</span><input value={draft.display_name} maxLength={48} onChange={event => setDraft({...draft,display_name:event.target.value})}/></label></div>
          <label className="field"><span>Bio</span><textarea maxLength={180} rows={2} value={draft.bio} onChange={event => setDraft({...draft,bio:event.target.value})}/></label>
          <div className="avatar-options">
            {avatarColors.map(color => <button className={"avatar-color tone-"+color} type="button" aria-label={color+" avatar"} aria-pressed={draft.avatar===color} key={color} onClick={() => setDraft({...draft,avatar:color})}/>)}
          </div>
          <div className="processor-actions"><button type="button" className="button button-outline" onClick={() => photo.current?.click()}><Upload size={15}/> Upload photo</button><button className="button destructive" type="button" disabled={!draft.avatar.startsWith("data:")} onClick={() => setDraft({...draft,avatar:"violet"})}>Remove photo</button><input type="file" hidden ref={photo} aria-label="Choose profile picture" accept="image/png,image/jpeg,image/webp" onChange={event => {
            const file = event.target.files?.[0];
            event.target.value=""; if (!file) return;setPending(true);setError("");void picture(file).then(avatar => setDraft(previous => ({...previous,avatar}))).catch(issue => setError(issue.message)).finally(() => setPending(false));
          }}/></div><small className="muted">Saving shares your picture and profile publicly. PNG, JPEG or WebP up to 2 MB.</small>
          {me && <p className="muted small">You can change your username once every seven days.</p>}
          {me && !!overview.blocks?.length && <div className="blocked-list"><b>Blocked people</b>{overview.blocks.map(person => <div key={person.id}><span>@{person.username}</span><button type="button" className="button button-outline action-small" disabled={pending} onClick={async () => {
            if (await action({action:"unblock",user:person.id})) await loadOverview().catch(error => setError(error.message));
          }}>Unblock</button></div>)}</div>}
        </>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="processor-actions"><button className="button button-primary" disabled={pending} type="submit">{deleteOpen ? "Permanently delete" : me ? "Save profile" : "Create identity"}</button>
          <button className="button button-outline" type="button" onClick={() => identity.current?.close()}>Cancel</button>
          {me && <button className="button button-outline" type="button" onClick={() => setDeleteOpen(!deleteOpen)}>{deleteOpen ? "Back" : "Delete identity"}</button>}</div>

      </form>}
    </dialog>

  </>;
}