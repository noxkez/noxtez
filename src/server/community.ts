import type { Database } from "./db";
import { HttpError,bigint,slug,string,uuid } from "./http";
import type { Profile } from "./auth";
import { avatarColors,reactionOptions } from "@/lib/community-public";

export type Room = { slug:string;title:string;description:string;active:boolean };
export type Reaction = { emoji:string;count:number;mine:boolean };
export type Message = {
  id:string;body:string;created_at:string;author_id:string;username:string;display_name:string;avatar:string;
  reply_id:string|null;reply_body:string|null;reply_name:string|null;reactions:Reaction[];
};
export async function rooms(db:Database,includeClosed = false) {
  return db.query<Room>("SELECT slug,title,description,active FROM noxtez.rooms WHERE active OR $1 ORDER BY CASE WHEN slug='general' THEN 0 ELSE 1 END,title",[includeClosed]);
}
export async function roomVersion(db:Database,room:string) {
  const [row] = await db.query<{version:string}>("SELECT version::text FROM noxtez.rooms WHERE slug=$1 AND active",[room]);
  if (!row) throw new HttpError(404,"This room is unavailable.");
  return row.version;
}
const bump = (db:Database,room:string) => db.query("UPDATE noxtez.rooms SET version=version+1 WHERE slug=$1",[room]);
const bumpAll = (db:Database) => db.query("UPDATE noxtez.rooms SET version=version+1 WHERE active");
const publicAvatar = "CASE WHEN p.avatar LIKE 'data:image/jpeg;base64,%' THEN 'photo' ELSE p.avatar END";

export async function messages(db:Database,room:string,profileId:string|null,before:string|null,search:string) {
  await roomVersion(db,room);
  const rows = await db.query<Message>(
    "SELECT m.id::text,m.body,m.created_at::text,m.author_id,p.username,p.display_name," + publicAvatar + " AS avatar, r.id::text AS reply_id,left(r.body,140) AS reply_body,r.display_name AS reply_name, " +
    "COALESCE((SELECT jsonb_agg(jsonb_build_object('emoji',e.emoji,'count',e.count,'mine',e.mine) ORDER BY e.emoji) FROM (" +
    "SELECT x.emoji,count(*)::int AS count,bool_or(x.profile_id=$2::uuid) AS mine FROM noxtez.reactions x " +
    "JOIN noxtez.profiles xp ON xp.id=x.profile_id AND NOT xp.suspended WHERE x.message_id=m.id AND NOT EXISTS " +
    "(SELECT 1 FROM noxtez.blocks xb WHERE xb.blocker_id=$2 AND xb.blocked_id=x.profile_id) GROUP BY x.emoji) e),'[]'::jsonb) AS reactions " +
    "FROM noxtez.messages m JOIN noxtez.profiles p ON p.id=m.author_id AND NOT p.suspended " +
    "LEFT JOIN LATERAL (SELECT rm.id,rm.body,rp.display_name FROM noxtez.messages rm JOIN noxtez.profiles rp ON rp.id=rm.author_id AND NOT rp.suspended " +
    "WHERE rm.id=m.reply_id AND NOT rm.hidden AND NOT EXISTS (SELECT 1 FROM noxtez.blocks rb WHERE rb.blocker_id=$2 AND rb.blocked_id=rm.author_id)) r ON true " +
    "WHERE m.room_slug=$1 AND NOT m.hidden AND ($3::bigint IS NULL OR m.id < $3) AND ($4='' OR strpos(lower(m.body),lower($4)) > 0) " +
    "AND NOT EXISTS (SELECT 1 FROM noxtez.blocks b WHERE b.blocker_id=$2 AND b.blocked_id=m.author_id) ORDER BY m.id DESC LIMIT 31",
    [room,profileId,before,search]);
  return { messages:rows.slice(0,30).reverse(),before:rows.length > 30 ? rows[29].id : null };
}

function avatar(value:unknown) {
  const input = string(value ?? "violet","Avatar",1,44_100);
  if (avatarColors.includes(input)) return input;
  if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/u.test(input)) throw new HttpError(400,"Select a valid generated color or JPEG profile picture.");
  const bytes = Buffer.from(input.slice(23),"base64");
  if (bytes.length < 4 || bytes.length > 32_000 || bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255 || bytes.at(-2) !== 255 || bytes.at(-1) !== 217) throw new HttpError(400,"The profile picture is not an accepted JPEG.");
  return input;
}
function checkedUsername(data:Record<string,unknown>){
  const username = string(data.username,"Username",3,24).toLowerCase();
  if (!/^[a-z][a-z0-9_]+$/u.test(username) || /^(?:admin|administrator|moderator|mod|support|owner|staff|system|noxtez|tez|official)(?:_|\d|$)/iu.test(username)) throw new HttpError(400,"Choose an available, nonreserved username with lowercase letters, digits or underscores.");
  return username;
}
export async function createProfile(db:Database,profileId:string,data:Record<string,unknown>) {
  const username=checkedUsername(data);
  const name = string(data.display_name ?? username,"Display name",1,48);
  const picture = avatar(data.avatar);
  const [profile] = await db.query<Profile>("INSERT INTO noxtez.profiles(id,username,display_name,avatar,bio) VALUES($1,$2,$3,$4,$5) ON CONFLICT(username) DO NOTHING RETURNING id,username,display_name,bio,avatar,suspended",[profileId,username,name,picture,string(data.bio??"","Bio",0,180)]);
  if (!profile) throw new HttpError(409,"That username is already taken.");
  return profile;
}
export async function editProfile(db:Database,profile:Profile,data:Record<string,unknown>) {
  return db.transaction(async tx => {
    const username=data.username===undefined ? profile.username : checkedUsername(data);
    if (username!==profile.username) {
      try {
        const rows=await tx.query("UPDATE noxtez.profiles SET username=$2,renamed_at=now() WHERE id=$1 AND NOT suspended AND (renamed_at IS NULL OR renamed_at<=now()-interval '7 days') RETURNING id",[profile.id,username]);
        if(!rows.length)throw new HttpError(409,"You can change your username once every seven days.");
      } catch(error){
        if((error as {code?:string}).code==="23505")throw new HttpError(409,"That username is already taken.");
        throw error;
      }
    }
    const [updated] = await tx.query<Profile>(
      "UPDATE noxtez.profiles SET display_name=$2,bio=$3,avatar=$4 WHERE id=$1 AND NOT suspended RETURNING id,username,display_name,bio,avatar,suspended",
      [profile.id,string(data.display_name,"Display name",1,48),string(data.bio,"Bio",0,180),avatar(data.avatar)]);
    if (!updated) throw new HttpError(403,"This identity cannot be edited.");
    await bumpAll(tx);
    return updated;
  });
}
export async function deleteProfile(db:Database,profile:Profile) {
  await db.transaction(async tx => {
    await tx.query("DELETE FROM noxtez.profiles WHERE id=$1",[profile.id]);
    await bumpAll(tx);
  });
}
async function messageVisible(db:Database,id:string,room:string,viewer:string) {
  return (await db.query<{id:string;author_id:string}>(
    "SELECT m.id::text,m.author_id FROM noxtez.messages m JOIN noxtez.profiles p ON p.id=m.author_id WHERE m.id=$1 AND m.room_slug=$2 AND NOT m.hidden AND NOT p.suspended AND NOT EXISTS (SELECT 1 FROM noxtez.blocks b WHERE b.blocker_id=$3 AND b.blocked_id=m.author_id)",
    [id,room,viewer]))[0];
}
export async function communityAction(db:Database,profile:Profile,data:Record<string,unknown>) {
  const room = slug(data.room);
  return db.transaction(async tx => {
    const [identity] = await tx.query("SELECT 1 FROM noxtez.profiles WHERE id=$1 AND NOT suspended FOR SHARE",[profile.id]);
    if (!identity) throw new HttpError(403,"This identity cannot participate.");
    const [live] = await tx.query("SELECT 1 FROM noxtez.rooms WHERE slug=$1 AND active FOR UPDATE",[room]);
    if (!live) throw new HttpError(404,"This room is unavailable.");
    if (data.action === "send") {
      const reply = data.reply ? bigint(data.reply) : null;
      const text = string(data.text,"Message",1,1500);
      if (reply && !await messageVisible(tx,reply,room,profile.id)) throw new HttpError(404,"The message you are replying to is unavailable.");
      const duplicate = await tx.query("SELECT 1 FROM noxtez.messages WHERE room_slug=$1 AND author_id=$2 AND body=$3 AND created_at > now()-interval '15 seconds' LIMIT 1",[room,profile.id,text]);
      if (duplicate.length) throw new HttpError(429,"That message was recently sent.");
      const [sent] = await tx.query<{id:string}>(
        "INSERT INTO noxtez.messages(room_slug,author_id,reply_id,body) VALUES($1,$2,$3,$4) RETURNING id::text",[room,profile.id,reply,text]);
      await bump(tx,room);
      return sent;
    }
    if (data.action === "unblock") {
      await tx.query("DELETE FROM noxtez.blocks WHERE blocker_id=$1 AND blocked_id=$2",[profile.id,uuid(data.user)]);
      return { ok:true };
    }
    const id = bigint(data.message);
    const target = await messageVisible(tx,id,room,profile.id);
    if (!target) throw new HttpError(404,"This message is unavailable.");
    if (data.action === "react") {
      const emoji = string(data.emoji,"Reaction",1,4);
      if (!reactionOptions.includes(emoji)) throw new HttpError(400,"Unknown reaction.");
      if (!(await tx.query("DELETE FROM noxtez.reactions WHERE message_id=$1 AND profile_id=$2 AND emoji=$3 RETURNING message_id",[id,profile.id,emoji])).length) {
        await tx.query("INSERT INTO noxtez.reactions(message_id,profile_id,emoji) VALUES($1,$2,$3)",[id,profile.id,emoji]);
      }
      await bump(tx,room);
    } else if (data.action === "report") {
      if (target.author_id === profile.id) throw new HttpError(400,"Choose a message from another account.");
      const inserted = await tx.query("INSERT INTO noxtez.reports(message_id,reporter_id,reason) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id",[id,profile.id,string(data.reason,"Report reason",3,240)]);
      if (!inserted.length) throw new HttpError(409,"You have already reported this message.");
    } else if (data.action === "block") {
      if (target.author_id === profile.id) throw new HttpError(400,"You cannot block your own identity.");
      await tx.query("INSERT INTO noxtez.blocks(blocker_id,blocked_id) VALUES($1,$2) ON CONFLICT DO NOTHING",[profile.id,target.author_id]);
    } else throw new HttpError(400,"Unknown community action.");
    return { ok:true };
  });
}
export async function publicProfile(db:Database,username:string) {
  const [profile] = await db.query<Omit<Profile,"suspended">>("SELECT p.id,p.username,p.display_name,p.bio," + publicAvatar + " AS avatar FROM noxtez.profiles p WHERE p.username=$1 AND NOT p.suspended",[username]);
  return profile;
}
export async function blockList(db:Database,id:string) {
  return db.query<{id:string;username:string}>("SELECT p.id,p.username FROM noxtez.blocks b JOIN noxtez.profiles p ON p.id=b.blocked_id WHERE b.blocker_id=$1 ORDER BY p.username LIMIT 200",[id]);
}

