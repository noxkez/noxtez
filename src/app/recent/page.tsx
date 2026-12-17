import {RecentPanel} from "@/components/preferences";
export const metadata={title:"Recent",robots:{index:false}};
export default function RecentPage(){
 return <><header className="page-heading"><h1>Recent</h1><p>Continue your work on this device.</p></header><RecentPanel full/></>;
}
