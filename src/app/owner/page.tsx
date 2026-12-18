import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ownerAuthConfig } from "@/server/owner-supabase";
import { admin } from "@/server/auth";
import { databaseConfigured,getDb } from "@/server/db";
import { Owner } from "@/components/owner";

export const metadata = { title:"Owner workspace",robots:{ index:false,follow:false } };
export default async function OwnerPage() {
  await connection();
  const config=ownerAuthConfig();
  if (!databaseConfigured() || !config) notFound();
  return <><header className="page-heading"><h1>Owner workspace</h1></header><Owner signedIn={await admin(await getDb())} enrollmentEnabled={config.enrollment} passwordOnly={config.passwordOnly}/></>;
}

