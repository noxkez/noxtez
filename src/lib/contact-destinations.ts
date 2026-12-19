export const DEFAULT_PUBLIC_CONTACT_EMAIL = "vishruthrayal@gmail.com";
export const MAX_PUBLIC_CONTACT_LINKS = 8;
export const MAX_PUBLIC_CONTACT_URL_LENGTH = 2048;

const networks = {
  linkedin:{label:"LinkedIn",domains:["linkedin.com"]},
  instagram:{label:"Instagram",domains:["instagram.com"]},
  youtube:{label:"YouTube",domains:["youtube.com","youtu.be"]},
  facebook:{label:"Facebook",domains:["facebook.com","fb.com"]},
  x:{label:"X",domains:["x.com","twitter.com"]},
} as const;
type Network=keyof typeof networks;
export type PublicContactProvider=Network|"other";
export type PublicContactLink={url:string;label:string;provider:PublicContactProvider};
export type PublicContactSettings={email:string;links:PublicContactLink[]};

const githubDomains=["git.io","github.blog","github.com","github.io","github.dev","githubusercontent.com","githubassets.com"];
const reservedTlds=new Set(["local","localhost","internal","lan","home","onion","test","example","invalid"]);
const privateParameters=new Set(["token","accesstoken","refreshtoken","idtoken","authorization","auth","code","key","apikey","password","secret","clientsecret","credential","credentials","session","sessionid","signature","sig","xamzsignature","xgoogsignature"]);
const labelPattern=/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;
const atomPattern=/^[A-Za-z0-9.!#$%&'*+/=?^_\x60{|}~-]+$/;
const belongs=(host:string,domain:string)=>host===domain||host.endsWith("."+domain);
function publicDomain(host:string){
  if(host.length>253)return false;
  const labels=host.split("."),top=labels.at(-1)??"";
  return labels.length>1&&!reservedTlds.has(top)&&/^[a-z][a-z0-9-]+$/i.test(top)&&labels.every(part=>labelPattern.test(part));
}

export function normalizePublicContactEmail(raw:unknown):string|null{
  if(typeof raw!=="string"||/[\u0000-\u001f\u007f]/u.test(raw))return null;
  const email=raw.trim();
  const [local,domain,...rest]=email.split("@");
  if(rest.length||email.length>254||!domain||!local||local.length>64||!atomPattern.test(local)||
    local.startsWith(".")||local.endsWith(".")||local.includes("..")||!publicDomain(domain.toLowerCase()))return null;
  return local+"@"+domain.toLowerCase();
}

function hasPrivateParameter(parameters:URLSearchParams){
  for(const key of parameters.keys())if(privateParameters.has(key.toLowerCase().replace(/[^a-z0-9]/g,"")))return true;
  return false;
}

export function inspectPublicContactUrl(raw:unknown):PublicContactLink|null{
  if(typeof raw!=="string"||/[\u0000-\u001f\\\u007f]/u.test(raw))return null;
  const value=raw.trim();
  if(!/^https:\/\//i.test(value)||value.length>MAX_PUBLIC_CONTACT_URL_LENGTH||/\s|%(?:0[0-9a-f]|1[0-9a-f]|7f|5c)/iu.test(value))return null;
  const authority=value.slice(8).split(/[/?#]/u,1)[0];
  if(authority.includes("@"))return null;
  try{
    const parsed=new URL(value);
    const host=parsed.hostname.toLowerCase().replace(/\.$/u,"");
    if(parsed.protocol!=="https:"||parsed.username||parsed.password||parsed.port||!publicDomain(host)||githubDomains.some(domain=>belongs(host,domain)))return null;
    const fragment=parsed.hash.slice(1).split("?").at(-1)??"";
    if(hasPrivateParameter(parsed.searchParams)||hasPrivateParameter(new URLSearchParams(fragment)))return null;
    parsed.hostname=host;
    const provider=(Object.keys(networks) as Network[]).find(network=>networks[network].domains.some(domain=>belongs(host,domain)))??"other";
    if(provider!=="other"&&parsed.pathname==="/")return null;
    const url=parsed.href;
    if(url.length>MAX_PUBLIC_CONTACT_URL_LENGTH)return null;
    return {url,provider,label:provider==="other"?host.replace(/^www\./u,""):networks[provider].label};
  }catch{return null;}
}

export function sanitizePublicContactLinks(values:unknown):PublicContactLink[]{
  if(!Array.isArray(values))return [];
  const seen=new Set<string>();
  const links:PublicContactLink[]=[];
  for(const value of values.slice(0,MAX_PUBLIC_CONTACT_LINKS)){
    const link=inspectPublicContactUrl(value);
    if(!link||seen.has(link.url))continue;
    seen.add(link.url);
    links.push(link);
  }
  return links.sort((left,right)=>Number(right.provider==="linkedin")-Number(left.provider==="linkedin"));
}

export function contactEmailHref(email:string,slot:number|null):string{
  const valid=normalizePublicContactEmail(email)??DEFAULT_PUBLIC_CONTACT_EMAIL;
  const [user,domain]=valid.split("@");
  const subject=slot?"Noxtez sponsorship — slot "+String(slot).padStart(2,"0"):"Noxtez sponsorship inquiry";
  return "mailto:"+encodeURIComponent(user).replace(/'/g,"%27")+"@"+domain+"?subject="+encodeURIComponent(subject);
}
