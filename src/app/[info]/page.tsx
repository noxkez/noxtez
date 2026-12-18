import { homeCapacity } from "@/server/sponsors";
import { Inquiry } from "@/components/inquiry";
import { publicCatalog } from "@/server/settings";
import { ShieldCheck, UsersRound, Sparkles, Mail, PanelsTopLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ChevronRight } from "lucide-react";
import { brand,contactEmail } from "@/lib/brand";
import { databaseConfigured,getDb } from "@/server/db";

const pages = {
  about:{ title:"About",summary:"A workspace for everyday digital tasks.",sections:[
    ["The toolkit","Drop files onto the home page to find compatible tools. Star your favourites to build a personal workspace, and return to recent tasks without keeping copies of your files."],
    ["Community and Tez","Community rooms are for discussing tools and suggesting improvements. Tez uses the enabled tool catalog to explain features and supported inputs."]
  ]},
  privacy:{ title:"Privacy",summary:"How the workspace handles your information.",sections:[
    ["Tools and local storage","Utility inputs, files and outputs are processed in your browser. Favorites, tool usage counts, local notes, checklists and settings stay in this browser. File history and copies are separate opt-ins under Settings. Copies use browser storage and can be removed there. Clearing site data removes these preferences."],
    ["Community","Usernames, display names, avatar colors, bios, public messages, and reactions are visible in the community. Newly selected profile pictures stay in this browser and are not uploaded. Older uploaded pictures are no longer shown; updating or deleting the profile removes its old picture from the live profile record. Authentication uses a session cookie. Reports, blocks and moderation records are stored for community operations. Delete your identity and posts from the profile menu."],
    ["Tez and sponsors","Tool guidance sends your question to Noxtez to search its catalog. General AI, when enabled and selected, sends recent conversation text to the configured inference provider. Sponsored placements record aggregate views and clicks. Campaign inquiries are saved privately with the contact email and message until removed by the owner. Opening a sponsor link takes you to the sponsor’s site."]
  ]},
  terms:{ title:"Terms",summary:"Rules for using the toolkit and community.",sections:[
    ["Your inputs","Use files and text that you have permission to process. Review generated results before relying on them in a consequential workflow."],
    ["Community participation","Keep messages relevant, respect other participants and avoid spam, harassment or sharing private data. Moderators can hide content or restrict identities to protect the community."],
    ["Service availability","Tool availability and limits can change. Keep copies of important inputs and results on your device."]
  ]},
  contact:{ title:"Contact",summary:"Send feedback or ask about the workspace.",sections:[
    ["Tool feedback","Use the Tool requests room to request a feature or report a problem with a utility. Include the tool name and the steps that led to the issue. Keep sensitive data out of public reports."],
    ["Community reports","Use the report action beside the relevant message to send a private report to the owner moderation queue."]
  ]}
};
type Props = {searchParams:Promise<{slot?:string}>;params:Promise<{info:string}>};
function find(info:string) { return Object.hasOwn(pages,info) ? pages[info as keyof typeof pages] : undefined; }
export function generateStaticParams() { return Object.keys(pages).map(info => ({info})); }
export async function generateMetadata({params}:Props) {
  const {info} = await params,page = find(info);
  return page ? { title:page.title,description:page.summary,alternates:{canonical:"/"+info} } : {};
}
export default async function InfoPage({params,searchParams}:Props) {
  const {info} = await params,page = find(info);
  if (!page) notFound();
  let note = "";
  if (databaseConfigured()) {
    await connection();
    const [entry] = await (await getDb()).query<{value:string}>("SELECT value FROM noxtez.settings WHERE key=$1",["page:"+info]);
    note = typeof entry?.value === "string" ? entry.value : "";
  }
  const capacity=info==="contact" && databaseConfigured()? await homeCapacity(await getDb()):0;
  const slot=capacity ? Number((await searchParams).slot):0;
  const count=info==="about"?(await publicCatalog()).length:0;
  return <><nav className="breadcrumbs" aria-label="Breadcrumb"><Link href="/">Workspace</Link><ChevronRight size={14}/><b>{page.title}</b></nav>
    <header className="story-heading panel"><div><span className="story-kicker">{info==="about"?count+" browser tools":brand}</span><h1>{info==="about"?"About "+brand:page.title}</h1><p>{page.summary}</p>
      {info==="about"&&<Link href="/tools" className="button button-primary"><PanelsTopLeft size={17}/>Explore tools</Link>}</div><div className="story-art" aria-hidden="true"/></header>
    <div className="story-grid">{page.sections.map(([heading,body],index)=>{const Icon=[ShieldCheck,UsersRound,Sparkles][index]; return <section key={heading} className="panel"><span className="tool-icon tone-blue"><Icon size={21}/></span><h2>{heading}</h2><p>{body}</p></section>;})}</div>
    {note && <p className="public-note">{note}</p>}
    {info==="contact"&&<><div className="processor-actions"><Link className="button button-outline" href="/community"><UsersRound size={17}/>Community</Link>{contactEmail&&<a className="button button-outline" href={"mailto:"+contactEmail}><Mail size={17}/>Email {brand}</a>}</div>
      {databaseConfigured()?<Inquiry capacity={capacity} initial={slot>0&&slot<=capacity?slot:0}/>:<p id="sponsorship" className="panel inquiry">Sponsorship inquiries are offline until the site owner connects a database.</p>}</>}
    </>;
}
