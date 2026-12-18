import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { databaseConfigured,getDb } from "@/server/db";
import { connection } from "next/server";
import { publicProfile } from "@/server/community";
export const metadata = { title:"Community profile",robots:{ index:false,follow:false } };
export default async function ProfilePage({ params }:{ params:Promise<{username:string}> }) {
  await connection();
  const {username} = await params;
  if (!databaseConfigured() || !/^[A-Za-z][A-Za-z0-9_]{2,23}$/.test(username)) notFound();
  const profile = await publicProfile(await getDb(),username.toLowerCase());
  if (!profile) notFound();
  return <><nav className="breadcrumbs"><Link href="/community">Community</Link></nav>
    <section className="panel info-panel profile-card"><Avatar id={profile.id} name={profile.display_name} theme={profile.avatar}/><div><h1>{profile.display_name}</h1><p>@{profile.username}</p></div>{profile.bio && <p>{profile.bio}</p>}</section></>;
}

