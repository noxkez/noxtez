import Link from "next/link";
import { Megaphone,Plus,Layers3,ArrowUpRight } from "lucide-react";
import { currentSponsor,publicBoard,type Placement,type PublicSponsorBoard } from "@/server/sponsors";
import { SponsorImpression } from "./sponsor-impression";

export async function SponsorSlot({ placement }: { placement:Placement }) {
  const sponsor = await currentSponsor(placement);
  return <aside className={"sponsor-card slot-"+placement} aria-label="Sponsored placement">
    {sponsor && <SponsorImpression id={sponsor.id}/>}
    {sponsor?.logo ? <img src={sponsor.logo} alt="" width="42" height="42"/> : <span className="tool-icon tone-blue"><Megaphone size={21}/></span>}
    <div><small>Sponsored</small><h2>{sponsor?.name ?? "Your brand here"}</h2>{sponsor?.description && <p>{sponsor.description}</p>}</div>
    {sponsor ? <a className="button button-outline" href={"/api/sponsors/"+sponsor.id} target="_blank" rel="sponsored noopener noreferrer">Visit sponsor</a> :
      <Link href="/contact#sponsorship" className="button button-outline">Sponsor a slot</Link>}
  </aside>;
}

export async function SponsorBoard(){
  return <SponsorBoardView {...await publicBoard()}/>;
}

export function SponsorBoardView({capacity,ads}:PublicSponsorBoard){
  if(capacity===null)return <aside className="sponsor-board" aria-label="Sponsored placements">
    <div className="board-title"><h2><Megaphone size={17}/>Sponsored</h2></div>
    <p>We couldn’t check placement availability right now.</p>
    <Link className="button board-action" href="/contact#sponsorship"><Megaphone size={15}/>Ask about sponsorship</Link>
  </aside>;
  if(capacity===0)return null;
  return <aside className="sponsor-board" aria-label="Sponsored placements">
    <div className="board-title"><h2><Megaphone size={17}/>Sponsored</h2><span>{capacity-ads.length} open</span></div>
    <div className="board-grid">{Array.from({length:capacity},(_,i)=>{
      const slot=i+1,ad=ads.find(x=>x.slot===slot);
      const number=String(slot).padStart(2,"0");
      if(ad)return <a key={slot} className="ad-tile booked" href={"/api/sponsors/"+ad.id} target="_blank" rel="sponsored noopener noreferrer">
        <SponsorImpression id={ad.id}/>{ad.logo ? <img src={ad.logo} alt=""/>:<span aria-hidden="true" className="ad-logo">{ad.name[0]}</span>}
        <div><strong>{ad.name}</strong>{" "}<small>{ad.description}</small></div>
        <ArrowUpRight size={14} className="sponsor-tile-arrow" aria-hidden="true"/>
        <span className="sr-only">Visit sponsor in a new tab</span>
      </a>;
      return <Link key={slot} prefetch={false} className="ad-tile unbooked" href={"/contact?slot="+slot+"#sponsorship"}>
        <span className="ad-logo" aria-hidden="true">{slot===1?<Layers3 size={25}/>:<Plus size={17}/>}</span>
        <div><strong>{slot===1?"Your brand here":"Slot "+number}</strong>{" "}<small>{slot===1?"Featured placement":"Available"}</small></div>
        <ArrowUpRight size={14} className="sponsor-tile-arrow" aria-hidden="true"/>
        <span className="sr-only">{slot===1?"Sponsor a slot":"Request placement"}</span>
      </Link>;
    })}</div>
    <Link className="button board-action" href="/contact#sponsorship"><Megaphone size={15}/>Request a placement</Link>
  </aside>;
}
