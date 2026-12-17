import type { CategoryId, Definition, InputField } from "./catalog";
import { sheet } from "./directory/sheet";
import { stats } from "./directory/stats";
import { math } from "./directory/math";
import { validate } from "./directory/validate";
import { date } from "./directory/date";
import { geo } from "./directory/geo";
import { barcodes } from "./directory/barcodes";
import { units } from "./directory/units";

export type Entry = [CategoryId, string, string, [string,string][], string?];
const libraries = { sheet, stats, math, date, geo, validate };
type Source = keyof typeof libraries | "barcode" | "unit";
export const operations = new Map<string, { source: Source; method: string }>();
const register = (source: Source, method:string) => {
  const id = source+"-"+method.toLowerCase().replace(/[^a-z0-9]+/g,"-");
  operations.set(id,{ source, method });
  return id;
};
function parameter([label, raw]:[string,string], index:number):InputField {
  const key = "p"+index;
  if (raw.startsWith("'")) return { key, label, type:"text", default:raw.slice(1) };
  if (raw.startsWith("@")) return { key, label, type:"date", default:raw.slice(1) };
  if (/^(true|false)$/.test(raw)) return {key,label,type:"choice",default:raw,choices:["true","false"]};
  return { key,label,type:/^[[{]/.test(raw) ? "json" : raw && Number.isFinite(Number(raw)) ? "number" : "text", default:raw };
}
const hints = {
  sheet:"Use decimals for rates unless the field specifies a percentage.",
  math:"Use radians for angles unless the field specifies degrees.",
  stats:"Check the sample size and units before interpreting a result.",
  validate:"This checks format only. It cannot confirm ownership, existence or authenticity.",
  date:"Calendar results use your device’s local time. Weekends are Saturday and Sunday.",
  geo:"Use GeoJSON with longitude first, then latitude. Distances are in kilometres, bearings in degrees and areas in square metres, unless otherwise specified."
};
export const operationTools:Definition[] = [
  ...Object.entries(libraries).flatMap(([key,entries])=> {
    const source = key as keyof typeof libraries;
    return entries.map(([category,method,title,args,about]):Definition => {
      const fields = args.map(parameter);
      const labels = fields.map(f=>f.label.toLowerCase()).join(", ");
      const name = method.replace(/([a-z])([A-Z])/g,"$1 $2").toLowerCase();
      const description = about || (source==="validate" ? "Check "+title.replace(/ (format )?checker$/i,"")+" syntax on your device." :
        source==="geo" ? "Use "+labels+" to "+(method.startsWith("boolean")?"check "+name.slice(8):"calculate "+title.toLowerCase())+"." :
        source==="date" ? "Find "+title.toLowerCase()+" using "+labels+"." : "Calculate "+title.toLowerCase()+" from "+labels+".");
      return { id:register(source,method),category,title,fields,description,
        keywords: [name, method, method==="differenceInYears"?"age calculator birthday years old":method==="differenceInCalendarDays"?"days between dates countdown duration":method==="intervalToDuration"?"age calculator years months days birthday":"", source==="sheet"?"spreadsheet excel formula":source==="geo"?"geojson map geographic":source==="validate"?"validate verify syntax":source,labels].join(" ").toLowerCase(),
        guide: "Replace the examples with your "+labels+". "+(fields.some(f=>f.type==="json")?"Use JSON for objects and matrices. Simple number lists also accept commas or line breaks. ":"")+(source==="sheet"?"Spreadsheet formula "+method+". ":"")+hints[source] };
    });
  }),
  ...units.map(([name,choices]):Definition => ({
    id:register("unit",name),category:"units",title:name+" Converter",
    description:"Convert "+name.toLowerCase()+" between "+choices.slice(0,5).join(", ")+(choices.length>5?" and more.":"."),
    keywords:(name==="Mass"?"weight kilograms grams pounds ounces tons ":name==="Area"?"land square feet meters acres guntha bigha ":name==="Power"?"watts horsepower ":name==="Energy"?"joules calories ":name==="Temperature"?"celsius fahrenheit kelvin ":name==="Volume"?"liters gallons cubic meters ":name==="Speed"?"mph kph ":name==="Torque"?"ft-lbs nm ":"")+"measure convert conversion units "+choices.join(" ").toLowerCase(),
    guide:"Enter a value and select the source and destination units. Unit symbols are case-sensitive. US customary measures apply.",
    fields:[{ key:"amount", label:"Value",type:"number",default:"1" },{key:"from",label:"From",type:"choice",choices,default:choices[0]},{key:"to",label:"To",type:"choice",choices,default:choices[1]}]
  })),
  ...barcodes.map(([method,name,sample]):Definition=>({
    id:register("barcode",method),category:"barcodes",title:name+" Generator",input:"text",sample,output:"SVG",
    description:"Create a scalable "+name+" barcode for print or screen.",
    keywords:"barcode generate svg labels "+method.toLowerCase(),
    guide:"Use the sample to see the "+name+" input pattern. Replace it with your own data, including any required check digits. Verify printed codes with a scanner before use."
  }))
];
