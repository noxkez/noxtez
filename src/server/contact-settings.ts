import {
  DEFAULT_PUBLIC_CONTACT_EMAIL,MAX_PUBLIC_CONTACT_LINKS,inspectPublicContactUrl,
  normalizePublicContactEmail,sanitizePublicContactLinks,type PublicContactProvider,type PublicContactSettings
} from "@/lib/contact-destinations";
import { databaseConfigured,getDb,type Database } from "./db";
import { HttpError } from "./http";
import { publicDatabaseRead } from "./public-db";

export const PUBLIC_CONTACT_KEY="public-contact";
const defaultContact:PublicContactSettings={email:DEFAULT_PUBLIC_CONTACT_EMAIL,links:[]};
// Owner chose to leave LinkedIn off; only an explicit dashboard edit adds it.
const envNetworks=[
  ["instagram","CONTACT_INSTAGRAM_URL"],
  ["youtube","CONTACT_YOUTUBE_URL"],["facebook","CONTACT_FACEBOOK_URL"],["x","CONTACT_X_URL"],
] satisfies Array<[PublicContactProvider,string]>;

export function publicContactDefaults(env:Record<string,string|undefined>=process.env):PublicContactSettings{
  const links=envNetworks.flatMap(([provider,key])=>{
    const link=inspectPublicContactUrl(env[key]);
    return link?.provider===provider?[link]:[];
  });
  // Legacy CONTACT_EMAIL may belong to a different account. Only the approved
  // public default or an explicit Owner edit should reach the Contact page.
  return {email:DEFAULT_PUBLIC_CONTACT_EMAIL,links};
}

export function parsePublicContactUpdate(data:Record<string,unknown>){
  const email=normalizePublicContactEmail(data.email);
  if(!email)throw new HttpError(400,"Enter a valid public contact email address.");
  if(!Array.isArray(data.urls)||data.urls.length>MAX_PUBLIC_CONTACT_LINKS)
    throw new HttpError(400,"Enter up to "+MAX_PUBLIC_CONTACT_LINKS+" contact links.");
  const urls:string[]=[];
  for(const [index,value] of data.urls.entries()){
    const link=inspectPublicContactUrl(value);
    if(!link)throw new HttpError(400,"Link "+(index+1)+" must be a public HTTPS URL without credentials. GitHub links aren’t allowed.");
    if(urls.includes(link.url))throw new HttpError(400,"Remove duplicate contact links.");
    urls.push(link.url);
  }
  return {email,urls};
}

export async function readContactSettings(db:Database):Promise<PublicContactSettings>{
  const [entry]=await db.query<{value:unknown}>("SELECT value FROM noxtez.settings WHERE key=$1",[PUBLIC_CONTACT_KEY]);
  if(!entry)return publicContactDefaults();
  const persisted=entry.value&&typeof entry.value==="object"&&!Array.isArray(entry.value)?entry.value as Record<string,unknown>:{};
  return {
    email:normalizePublicContactEmail(persisted.email)??DEFAULT_PUBLIC_CONTACT_EMAIL,
    links:sanitizePublicContactLinks(persisted.urls),
  };
}

const readPublicContact=publicDatabaseRead("public_contact_unavailable",
  async()=>readContactSettings(await getDb()),
  ()=>defaultContact
);
export const publicContactSettings=():Promise<PublicContactSettings>=>
  databaseConfigured()?readPublicContact():Promise.resolve(publicContactDefaults());
