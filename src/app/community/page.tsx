import { Community } from "@/components/community";
import { SponsorSlot } from "@/components/sponsor";

export const metadata = { title:"Community",description:"Public rooms for Noxtez tools, workflows and feedback.",alternates:{canonical:"/community"} };
export default function CommunityPage() {
  return <><h1 className="sr-only">Community</h1><Community/><SponsorSlot placement="community"/></>;
}
