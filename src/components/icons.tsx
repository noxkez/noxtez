import {
  Crop,RotateCw,Scaling,Contrast,Pipette,FlipHorizontal,Stamp,Sparkles,Frame,Blend,ShieldOff,Highlighter,Link2,Bookmark,ScanText,FilePenLine,Signature,Eraser,Shapes,Archive,Camera,Palette,Clapperboard,CalendarDays, Ruler, BadgeCheck, Calculator, ChartColumn, MapPin, Barcode,
  ArrowLeftRight, Binary, Braces, ChartNoAxesCombined, CodeXml, Combine, FileText,
  Grid2X2, Image, KeyRound, LockKeyhole, Minimize2, QrCode, Table2, TextCursorInput,
  type LucideIcon
} from "lucide-react";

const icons: Record<string,LucideIcon> = {
  crop:Crop,rotate:RotateCw,resize:Scaling,contrast:Contrast,pick:Pipette,flip:FlipHorizontal,stamp:Stamp,edit:Sparkles,frame:Frame,blur:Blend,metadata:ShieldOff,highlight:Highlighter,link:Link2,bookmark:Bookmark,scan:ScanText,write:FilePenLine,signature:Signature,erase:Eraser,draw:Shapes,archive:Archive,camera:Camera,
  palette:Palette,media:Clapperboard,calendar:CalendarDays, ruler:Ruler, check:BadgeCheck, math:Calculator, stats:ChartColumn, map:MapPin, barcode:Barcode,
  file:FileText, image:Image, code:CodeXml, table:Table2, text:TextCursorInput, lock:LockKeyhole,
  chart:ChartNoAxesCombined, grid:Grid2X2, merge:Combine, braces:Braces, compress:Minimize2,
  repeat:ArrowLeftRight, key:KeyRound, qr:QrCode, binary:Binary
};
export function ToolIcon({ name, size = 20 }: { name: string; size?: number }) {
  const Icon = icons[name] ?? Grid2X2;
  return <Icon size={size} strokeWidth={1.75} aria-hidden="true"/>;
}
export function Mark({ assistant = false }: { assistant?: boolean }) {
  return assistant ? <span className="tez-mark" aria-hidden="true"><i/><i/></span> :
    <span className="brand-mark" aria-hidden="true"><i/><i/><i/></span>;
}

