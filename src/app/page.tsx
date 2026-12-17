import { UniversalDrop } from "@/components/discover";
import { SponsorBoard } from "@/components/sponsor";

export default function Home() {
  return <div className="home-stage tool-home-stage">
    <UniversalDrop/>
    <SponsorBoard/>
  </div>;
}
