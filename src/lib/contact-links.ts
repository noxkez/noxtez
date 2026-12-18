const networks = {
 github:{label:"GitHub",hosts:["github.com","www.github.com"]},
 linkedin:{label:"LinkedIn",hosts:["linkedin.com","www.linkedin.com"]},
 instagram:{label:"Instagram",hosts:["instagram.com","www.instagram.com"]},
 youtube:{label:"YouTube",hosts:["youtube.com","www.youtube.com"]},
 facebook:{label:"Facebook",hosts:["facebook.com","www.facebook.com"]},
 x:{label:"X",hosts:["x.com","www.x.com","twitter.com","www.twitter.com"]},
} as const;
type Network=keyof typeof networks;
type Destination={id:"email"|Network;label:string;href:string};
type Config=Partial<Record<"email"|Network,string>>;
export function sponsorshipSlot(raw:unknown,capacity?:number) {
  if(typeof raw!=="string" || !/^[1-9]\d?$/.test(raw))return null;
  const value=Number(raw);
  return value<=Math.min(capacity??24,24)?value:null;
}
export function createPublicContactLinks(config:Config,slot:number|null):Destination[]{
 const links:Destination[]=[];
 const email=config.email?.trim();
 if(email && /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9]+(?:[.-][A-Za-z0-9]+)*\.[A-Za-z]{2,63}$/.test(email)){
   const [user,domain]=email.split("@");
   const subject=slot?"Noxtez sponsorship — slot "+String(slot).padStart(2,"0"):"Noxtez sponsorship inquiry";
   links.push({id:"email",label:email,href:"mailto:"+encodeURIComponent(user)+"@"+domain+"?subject="+encodeURIComponent(subject)});
 }
 for(const id of Object.keys(networks) as Network[]){
   try{
     const url=new URL(config[id]??"");
     const item=networks[id];
     if(url.protocol!=="https:" || url.username || url.password || url.port || url.pathname==="/" ||
        !(item.hosts as readonly string[]).includes(url.hostname))continue;
     links.push({id,label:item.label,href:url.toString()});
   }catch{}
 }
 return links;
}
