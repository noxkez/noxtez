import { publicBoard } from "@/server/sponsors";
import { sponsorshipSlot } from "@/lib/contact-links";
import { contactEmailHref } from "@/lib/contact-destinations";
import { publicContactSettings } from "@/server/contact-settings";
import styles from "./contact.module.css";
import { publicCatalog } from "@/server/settings";
import { ShieldCheck, UsersRound, Sparkles, Mail, PanelsTopLeft, Link2, Linkedin, Instagram, Youtube, Facebook, AtSign, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ChevronRight } from "lucide-react";
import { brand } from "@/lib/brand";
import { databaseConfigured,getDb } from "@/server/db";

const pages = {
  about:{ title:"About",summary:"A workspace for everyday digital tasks.",sections:[
    ["The toolkit","Drop files onto the home page to find compatible tools. Star your favourites to build a personal workspace, and return to recent tasks without keeping copies of your files."],
    ["Community and Tez","Community rooms are for discussing tools and suggesting improvements. Tez uses the enabled tool catalog to explain features and supported inputs."]
  ]},
  privacy:{ title:"Privacy",summary:"How the workspace handles your information.",sections:[
    ["Tools and local storage","Utility inputs, files and outputs are processed in your browser. Favorites, tool usage counts, local notes, checklists and settings stay in this browser. Supported workspaces can keep active files in browser storage so they reopen when you refresh the same tab. These files are not uploaded. File history and copies you choose to keep for later are separate. To remove local files and drafts, use Clear local data in Settings or clear this site’s browser data."],
    ["Community","Usernames, display names, generated avatar colors, bios, public messages, and reactions are visible in the community. A profile photo you choose stays in this browser and is not shared with other people. Authentication uses a session cookie. Reports, blocks and moderation records are stored for community operations. Delete your identity and posts from the profile menu."],
    ["Tez and sponsors","Tool guidance sends your question to Noxtez to search its catalog. General AI, when enabled and selected, sends recent conversation text to the configured inference provider. Sponsored placements record aggregate views and clicks. Following an external link opens the destination service, which has its own privacy policy."]
  ]},
  terms:{ title:"Terms",summary:"Rules for using the toolkit and community.",sections:[
    ["Your inputs","Use files and text that you have permission to process. Review generated results before relying on them in a consequential workflow."],
    ["Community participation","Keep messages relevant, respect other participants and avoid spam, harassment or sharing private data. Moderators can hide content or restrict identities to protect the community."],
    ["Service availability","Tool availability and limits can change. Keep copies of important inputs and results on your device."]
  ]},
  contact:{ title:"Contact",summary:"Find public contact details and ask about sponsorship.",sections:[
    ["Tool feedback","Use the Tool requests room to request a feature or report a problem with a utility. Include the tool name and the steps that led to the issue. Keep sensitive data out of public reports."],
    ["Community reports","Use the report action beside the relevant message to send a private report to the owner moderation queue."]
  ]}
};
type Props = {searchParams:Promise<{slot?:string|string[]}>;params:Promise<{info:string}>};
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
    try {
      const [entry] = await (await getDb()).query<{value:string}>("SELECT value FROM noxtez.settings WHERE key=$1",["page:"+info]);
      note = typeof entry?.value === "string" ? entry.value : "";
    } catch (error) {
      if (info !== "contact") throw error;
    }
  }
  const [board,contact]=info==="contact"?await Promise.all([publicBoard().catch(()=>null),publicContactSettings()]):[null,null];
  const slot=contact?sponsorshipSlot((await searchParams).slot,board?.capacity??undefined):null;
  const emailHref=contact?contactEmailHref(contact.email,slot):"";
  const icons={linkedin:Linkedin,instagram:Instagram,youtube:Youtube,facebook:Facebook,x:AtSign,other:Link2};
  const count=info==="about"?(await publicCatalog()).length:0;
  return <><nav className="breadcrumbs" aria-label="Breadcrumb"><Link href="/">Workspace</Link><ChevronRight size={14}/><b>{page.title}</b></nav>
    <header className="story-heading panel"><div><span className="story-kicker">{info==="about"?count+" browser tools":brand}</span><h1>{info==="about"?"About "+brand:page.title}</h1><p>{page.summary}</p>
      {info==="about"&&<Link href="/tools" className="button button-primary"><PanelsTopLeft size={17}/>Explore tools</Link>}</div><div className="story-art" aria-hidden="true"/></header>
    {contact&&<section id="sponsorship" className={"panel "+styles.contact} aria-labelledby="sponsorship-title">
      <span className={styles.kicker}>Advertising</span>
      <h2 id="sponsorship-title">{slot ? "Sponsorship · Slot "+String(slot).padStart(2,"0") : "Sponsorship"}</h2>
      <p>{slot ? "Please mention this slot when you get in touch. " : ""}Include your brand, website, and preferred campaign dates. We’ll confirm availability before booking.</p>
      <ul className={styles.links} aria-label="Public contact links">
        <li><a href={emailHref} className={styles.link} data-contact-provider="email">
          <span className={styles.badge}><Mail aria-hidden="true" size={25}/></span>
          <span className={styles.linkCopy}><strong>Email</strong><small>{contact.email}</small></span>
          <ArrowUpRight aria-hidden="true" size={18}/>
        </a></li>
        {contact.links.map(({url,label,provider})=>{const Icon=icons[provider];return <li key={url}><a href={url} className={styles.link} data-contact-provider={provider} rel="noopener noreferrer">
          <span className={styles.badge}><Icon aria-hidden="true" size={25}/></span>
          <span className={styles.linkCopy}><strong>{label}</strong></span>
          <ArrowUpRight aria-hidden="true" size={18}/>
        </a></li>;})}
      </ul>
      <Link href="/community" className="button button-outline"><UsersRound aria-hidden="true" size={17}/> Community</Link>
    </section>}
    <div className="story-grid">{page.sections.map(([heading,body],index)=>{const Icon=[ShieldCheck,UsersRound,Sparkles][index]; return <section key={heading} className="panel"><span className="tool-icon tone-blue"><Icon size={21}/></span><h2>{heading}</h2><p>{body}</p></section>;})}</div>
    {note && <p className="public-note">{note}</p>}
    </>;
}
