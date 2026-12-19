"use client";
import { useCallback,useEffect,useRef,useState,type FormEvent } from "react";
import { Upload, UserRound, Settings2, X, Trash2 } from "lucide-react";
import { avatarColors } from "@/lib/community-public";
import { clearLocal } from "@/lib/local-files";
import { clearPersistentToolDrafts } from "@/lib/persistent-tool-drafts";
import { clearHomeTrayDraft } from "@/lib/home-tray-draft";
import { clearWorkbenchLocalData } from "@/lib/workbench-copy";
import { clearPersonal } from "@/lib/personal";
import { clearTextDraft } from "@/lib/workspace-drafts";
import { clearLocalProfilePhoto,saveLocalProfilePhoto,useLocalProfilePhoto } from "@/lib/profile-photo";
import type { Profile } from "@/server/auth";
import { Avatar } from "./avatar";
import { prepareLocalProfilePhoto } from "@/lib/profile-photo-image";
type Block = { id:string;username:string };

type Overview = { available:boolean;me:Profile|null;blocks?:Block[] };
const endpoint = "/api/community";
class CommunityRequestError extends Error {
  constructor(message:string,readonly status:number){super(message);}
}
async function json<T>(url:string,options?:RequestInit):Promise<T> {
  const response = await fetch(url,options);
  const data = await response.json();
  if (!response.ok) throw new CommunityRequestError(data.error || "Community request failed.",response.status);
  return data as T;
}

export function openProfile() { window.dispatchEvent(new Event("noxtez:profile")); }
export function ProfileSettings() {
  const [overview,setOverview] = useState<Overview|null>(null);
  const [settings,setSettings] = useState(false);
  const [confirmClear,setConfirmClear] = useState(false);
  const photo = useRef<HTMLInputElement>(null);
  const photoRequest = useRef(0);
  const [draftPhoto,setDraftPhoto] = useState<string|null>();
  const [error,setError] = useState("");
  const [usernameError,setUsernameError] = useState("");
  const usernameVersion = useRef(0);

  const [pending,setPending] = useState(false);

  const [deleteOpen,setDeleteOpen] = useState(false);
  const [draft,setDraft] = useState({ username:"",display_name:"",bio:"",avatar:"violet" });

  const identity = useRef<HTMLDialogElement>(null);
  const me = overview?.me;
  const savedPhoto = useLocalProfilePhoto(me?.id);
  const previewPhoto = draftPhoto === undefined ? savedPhoto : draftPhoto;
  const loadOverview = useCallback(async () => {
    const info = await json<Overview>(endpoint+"?profile=1");
    setOverview(info);return info;
  },[]);
  useEffect(() => { void loadOverview().catch(() => {}); },[loadOverview]);
  function changed(message:string) {window.dispatchEvent(new CustomEvent("noxtez:identity",{detail:message}));}
  useEffect(() => {
    function open() {
      photoRequest.current++;usernameVersion.current++;setUsernameError("");setPending(false);setDraftPhoto(undefined);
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
    const usernameAction=data.action==="create"||data.action==="edit";
    const version=usernameVersion.current;
    if(usernameAction)setUsernameError("");
    try {
      const result = await json<{me?:Profile;ok?:boolean}>(endpoint,{ method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({room:"general",...data}) });
      if (success) changed(success);
      return result;
    } catch (error) {
      if(usernameAction&&error instanceof CommunityRequestError&&error.status===409&&error.message==="That username is already taken."){
        if(version===usernameVersion.current)setUsernameError("This username is not available. Choose another one.");
      }else setError(error instanceof Error ? error.message : "The request failed.");
      return null;
    }
    finally { setPending(false); }
  }

  async function submitIdentity(event:FormEvent) {
    event.preventDefault();
    if (pending) return;
    const current = overview?.me;
    // Build the payload explicitly. The local photo is a separate state and never sent.
    const data = deleteOpen && current ? { action:"delete",username:new FormData(event.currentTarget as HTMLFormElement).get("confirm_username") } :
      { username:draft.username,display_name:draft.display_name || draft.username,bio:draft.bio,avatar:draft.avatar,action:current ? "edit" : "create" };
    const result = await action(data,deleteOpen ? "Your community identity was deleted." : current ? "Profile saved." : "Community identity created.");
    if (!result) return;
    if (deleteOpen && current) {
      try { saveLocalProfilePhoto(current.id,null); } catch { /* The identity was still removed. */ }
    } else if (result.me && draftPhoto !== undefined) {
      try { saveLocalProfilePhoto(result.me.id,draftPhoto); }
      catch {
        setOverview(previous=>({ available:true,blocks:previous?.blocks ?? [],me:result.me! }));
        setError("Your public profile was saved, but this browser could not save the local photo. Check your browser storage and try again.");
        return;
      }
    }
    identity.current?.close();
    await loadOverview().catch(error => setError(error.message));
  }

  return <><button className="profile-trigger" aria-label="Profile and settings" title="Profile and settings" onClick={openProfile}>{me ? <Avatar id={me.id} name={me.display_name} theme={me.avatar}/> : <UserRound size={21}/>}</button>
    <dialog className="action-dialog profile-dialog" ref={identity} onClose={() => { photoRequest.current++;usernameVersion.current++;setUsernameError("");setDraftPhoto(undefined);setError(""); setDraft({ username:"",display_name:"",bio:"",avatar:"violet" }); }} aria-labelledby="identity-title"><div className="panel-header"><h2 id="identity-title">{deleteOpen ? "Delete your identity" : settings ? "Data settings" : "Profile"}</h2><button className="icon-button" aria-label="Close profile" onClick={() => { identity.current?.close(); setError(""); }}><X size={18}/></button></div>
      {!deleteOpen && <div className="profile-tabs"><button aria-pressed={!settings} onClick={() => setSettings(false)}><UserRound size={16}/> Profile</button><button aria-pressed={settings} onClick={() => setSettings(true)}><Settings2 size={16}/> Data settings</button></div>}
{settings ? <section className="stack-form"><h3>On this browser</h3><p className="muted">Clear saved tools, recent activity, preferences, your local profile picture and your active workspace. Your public community profile is managed separately.</p>
{confirmClear ? <div className="processor-actions"><button className="button destructive" onClick={async () => { try{ await clearLocal(true); await clearWorkbenchLocalData(); await clearHomeTrayDraft(); await clearPersistentToolDrafts(); clearTextDraft(); clearPersonal(); clearLocalProfilePhoto(); window.location.reload(); }catch{setError("Could not clear data in this browser.");} }}>Confirm clear</button><button className="button button-outline" onClick={() => setConfirmClear(false)}>Cancel</button></div> : <button className="button button-outline" onClick={() => setConfirmClear(true)}><Trash2 size={16}/> Clear browser data</button>}
{me && <><h3>Community account</h3><p>Remove your public profile, messages, reactions and blocks.</p><button className="button destructive" onClick={() => { setSettings(false);setDeleteOpen(true); }}>Delete account and posts</button></>}</section> :
!overview || !overview.available ? <p className="inset" role="status">{error || (overview ? "Community profiles are offline." : "Loading profile…")}</p> : <form className="stack-form" onSubmit={submitIdentity}>
        {deleteOpen ? <><p>This removes your profile, messages, and reactions from the live community. Enter @{me?.username} without the @ to confirm.</p><label className="field"><span>Confirm username</span><input name="confirm_username" required autoComplete="off"/></label></> : <>
          <div className="profile-preview"><Avatar name={draft.display_name || draft.username || "?"} theme={draft.avatar} localPreview={previewPhoto}/><div><h3>{draft.display_name || draft.username || "Set up profile"}</h3><p>{draft.username ? "@"+draft.username : "Community profile"}</p></div></div>
          <p className="muted small">Your username, display name, bio and avatar color are public. Your picture stays in this browser.</p>
          <div className="field-grid"><label className="field"><span>Username</span><input aria-label="Username" aria-describedby={usernameError?"username-error username-help":"username-help"} aria-invalid={!!usernameError} autoCapitalize="none" autoCorrect="off" spellCheck={false} value={draft.username} minLength={3} maxLength={24} pattern="[A-Za-z][A-Za-z0-9_]{2,23}" required onChange={event => {
            const username=event.target.value;
            usernameVersion.current++;setUsernameError("");setDraft(previous=>({...previous,username}));
          }}/>{usernameError&&<small className="form-error" id="username-error" role="alert">{usernameError}</small>}<small id="username-help">Unique across Noxtez. Uppercase and lowercase count as the same name.</small></label>
          <label className="field"><span>Display name</span><input value={draft.display_name} maxLength={48} onChange={event => setDraft({...draft,display_name:event.target.value})}/></label></div>
          <label className="field"><span>Bio</span><textarea maxLength={180} rows={2} value={draft.bio} onChange={event => setDraft({...draft,bio:event.target.value})}/></label>
          <div className="avatar-options">
            {avatarColors.map(color => <button className={"avatar-color tone-"+color} type="button" aria-label={color+" avatar"} aria-pressed={draft.avatar===color} key={color} onClick={() => setDraft({...draft,avatar:color})}/>)}
          </div>
          <div className="processor-actions"><button type="button" className="button button-outline" disabled={pending} onClick={() => photo.current?.click()}><Upload size={15}/> Choose local photo</button><button className="button destructive" type="button" disabled={pending || !previewPhoto} onClick={() => setDraftPhoto(null)}>Remove photo</button><input type="file" hidden ref={photo} aria-label="Choose profile picture" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" disabled={pending} onChange={event => {
            const file = event.target.files?.[0];
            event.target.value=""; if (!file) return;
            const request=++photoRequest.current;
            setPending(true);setError("");
            void prepareLocalProfilePhoto(file).then(image=>{ if (request===photoRequest.current) setDraftPhoto(image); })
              .catch(issue=>{ if (request===photoRequest.current) setError(issue instanceof Error ? issue.message : "Could not open this picture."); })
              .finally(()=>{ if (request===photoRequest.current) setPending(false); });
          }}/></div><small className="muted">Your photo is never uploaded. Others see your initials and selected color. PNG, JPEG or WebP up to 10 MB and 16 megapixels.</small>
          {me ? <p className="muted small">You can change your username once every seven days.</p> : <p className="muted small">Clearing site cookies or letting this guest session expire can permanently remove your access.</p>}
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
