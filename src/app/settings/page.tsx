import {Preferences} from "@/components/preferences";
export const metadata={title:"Settings",robots:{index:false}};
export default function SettingsPage(){
 return <><header className="page-heading"><h1>Settings</h1><p>Personalize this browser and choose what it remembers.</p></header><Preferences/></>;
}
