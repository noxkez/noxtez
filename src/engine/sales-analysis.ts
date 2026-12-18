import {encodeCsv,parseDelimitedRows,type CsvDelimiter} from "./csv";
export const MAX_SALES_BYTES=8_000_000;
const DAY=86_400_000;
const monthNames=["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];
export type DateFormat="iso"|"day-first"|"month-first"|"tally"|"excel";
export type SalesTable={headers:string[],rows:string[][]};
export type SalesMapping={date:number,amount:number,group?:number,order?:number,currency?:number,filter?:number,filterValue?:string,dateFormat:DateFormat,decimal:"dot"|"comma"};
export const headerKey=(value:string)=>value.normalize("NFKC").trim().toLowerCase().replace(/[^a-z0-9]+/g,"");
export function salesTable(raw:string[][]):SalesTable {
  const rows=raw.filter(row=>row.some(value=>value.trim()!==""));
  if(rows.length<2||rows.length>100_001)throw Error("Use one header row followed by 1–100,000 data rows.");
  const width=rows[0].length;
  if(width<2||width>256)throw Error("Use 2–256 columns with dates and sales amounts.");
  if(rows.slice(1).some(row=>row.slice(width).some(cell=>cell.trim())))throw Error("Some rows contain data past the header. Keep one table with column headings.");
  return {headers:rows[0].map((name,index)=>name.trim()||"Column "+(index+1)),rows:rows.slice(1)};
}
export function csvSalesTable(source:string,delimiter:CsvDelimiter=","){return salesTable(parseDelimitedRows(source,delimiter));}
export function suggestSalesMapping(table:SalesTable):SalesMapping {
  const keys=table.headers.map(headerKey);
  const find=(names:string[])=>names.map(name=>keys.indexOf(name)).find(index=>index!==-1);
  const date=find(["day","date","createdat","orderdate","vchdate","voucherdate","salesdate","transactiondate"]);
  const amount=find(["netsales","totalsales","salesamount","invoicetotal","total","amount","sales"]);
  const isShopifyOrders=keys.includes("lineitemname")&&keys.includes("createdat")&&keys.includes("total");
  const order=isShopifyOrders?find(["name","ordernumber","orderid","id"]):undefined;
  const group=isShopifyOrders?find(["source","shippingcountry","billingcountry"]):
    find(["producttitle","product","item","category","particulars","ledger","channel","saleschannel","source","region"]);
  const voucher=find(["vchtype","vouchertype"]);
  const sales=voucher===undefined?undefined:table.rows.find(row=>row[voucher]?.trim().toLowerCase()==="sales")?.[voucher]?.trim();
  let dateFormat:DateFormat="iso";
  const examples=date===undefined?[]:table.rows.slice(0,25).map(row=>row[date]?.trim()).filter(Boolean);
  if(examples.length&&examples.every(date=>/^\d{1,2}[-\s][A-Z]{3}[-\s]\d{2,4}$/i.test(date)))dateFormat="tally";
  return {date:date??-1,amount:amount??-1,group,order,currency:find(["currency","currencycode","currencyiso","isocurrencycode"]),filter:sales!==undefined?voucher:undefined,filterValue:sales,dateFormat,decimal:"dot"};
}
function dayNumber(year:number,month:number,day:number) {
  if(year<1900||year>2200)return undefined;
  const timestamp=Date.UTC(year,month-1,day), date=new Date(timestamp);
  if(date.getUTCFullYear()!==year||date.getUTCMonth()!==month-1||date.getUTCDate()!==day)return undefined;
  return timestamp/DAY;
}
export function parseSalesDate(value:string,format:DateFormat):number|undefined {
  value=value.trim();
  if(format==="excel"){
    if(!/^\d{1,6}(?:\.\d+)?$/.test(value))return undefined;
    const serial=Math.trunc(Number(value));
    if(serial<1||serial===60||serial>109_940)return undefined;
    return (Date.UTC(1899,11,31)/DAY)+serial-(serial>60?1:0);
  }
  if(format==="iso"){
    const match=/^(\d{4})-(\d{2})-(\d{2})(?:$|[T ]\d{2}:\d{2})/.exec(value);
    return match?dayNumber(+match[1],+match[2],+match[3]):undefined;
  }
  if(format==="tally"){
    const match=/^(\d{1,2})[-\s]([A-Z]{3})[-\s](\d{2}|\d{4})$/i.exec(value);
    if(!match)return undefined;
    return dayNumber(match[3].length===2?2000+ +match[3]:+match[3],monthNames.indexOf(match[2].toLowerCase())+1,+match[1]);
  }
  const match=/^(\d{1,2})([./-])(\d{1,2})\2(\d{4})$/.exec(value);
  if(!match)return undefined;
  return dayNumber(+match[4],format==="day-first"?+match[3]:+match[1],format==="day-first"?+match[1]:+match[3]);
}
export function dateLabel(day:number){return new Date(day*DAY).toISOString().slice(0,10);}
export function parseSalesAmount(input:string,decimal:SalesMapping["decimal"]):number|undefined {
  let value=input.trim(), sign=1;
  if(value.startsWith("(")&&value.endsWith(")")){sign=-1;value=value.slice(1,-1).trim();}
  else if(value.startsWith("-")||value.startsWith("+")){if(value[0]==="-")sign=-1;value=value.slice(1);}
  const d=decimal==="dot"?".":",", thousands=decimal==="dot"?",":".";
  const [whole,fraction="",...extra]=value.split(d);
  if(extra.length||!/^\d{0,2}$/.test(fraction))return undefined;
  const groups=whole.split(thousands);
  if(groups.length===1?!/^\d+$/.test(whole):
    !/^\d{1,3}$/.test(groups[0])||!/^\d{3}$/.test(groups.at(-1)??"")||
    !(groups.slice(1,-1).every(part=>/^\d{3}$/.test(part))||decimal==="dot"&&groups.slice(1,-1).every(part=>/^\d{2}$/.test(part))))return undefined;
  const amount=Number(groups.join(""))*100+Number(fraction.padEnd(2,"0"));
  return Number.isSafeInteger(amount)?amount*sign:undefined;
}
const integer=(cents:number)=>{if(!Number.isSafeInteger(cents))throw Error("The total exceeds the safely supported amount.");return cents;};
type Entry={date:number,amount:number,group:string,currency:string};
export function salesEntries(table:SalesTable,map:SalesMapping) {
  if(!Number.isInteger(map.date)||!Number.isInteger(map.amount)||map.date<0||map.amount<0||map.date===map.amount)
    throw Error("Select separate date and amount columns.");
  const data:Entry[]=[];
  const ids=new Map<string,Entry>();
  let filtered=0,invalidDate=0,invalidAmount=0,missingOrder=0,missingCurrency=0,repeated=0;
  const filterValue=map.filterValue?.trim().toLowerCase();
  if(map.filter!==undefined&&!filterValue)throw Error("Enter the exact value to keep from the selected filter column.");
  for(const row of table.rows){
    if(map.filter!==undefined&&(row[map.filter]??"").trim().toLowerCase()!==filterValue){filtered++;continue;}
    const date=parseSalesDate(row[map.date]??"",map.dateFormat);
    const amount=parseSalesAmount(row[map.amount]??"",map.decimal);
    const id=map.order===undefined?undefined:row[map.order]?.trim();
    if(date===undefined){invalidDate++;continue;}
    if(amount===undefined){invalidAmount++;continue;}
    if(map.order!==undefined&&!id){missingOrder++;continue;}
    const currency=map.currency===undefined?"":(row[map.currency]??"").trim().toUpperCase();
    if(map.currency!==undefined&&!currency){missingCurrency++;continue;}
    const group=map.group===undefined?"All rows":(row[map.group]?.trim()||"(blank)");
    const entry={date,amount,group,currency};
    if(id){
      const prior=ids.get(id);
      if(prior){
        if(prior.date!==date||prior.amount!==amount||prior.group!==group||prior.currency!==currency)
          throw Error("A repeated order ID has conflicting data. Use a report with one row per order, or remove the grouping column if order rows have different groups.");
        repeated++;continue;
      }
      ids.set(id,entry);
    }
    data.push(entry);
  }
  if(!data.length)throw Error("No usable rows. Verify the date format, one-currency amounts, and mapped columns.");
  let first=Infinity,last=-Infinity;
  for(const item of data){first=Math.min(first,item.date);last=Math.max(last,item.date);}
  return {data,first,last,filtered,invalidDate,invalidAmount,missingOrder,missingCurrency,repeated};
}
export function compareSales(source:ReturnType<typeof salesEntries>,days:number,end=source.last){
  if(!Number.isInteger(days)||days<1||days>366)throw Error("Enter a period length from 1 to 366 days.");
  if(!Number.isInteger(end))throw Error("Choose a valid period end date.");
  const currentStart=end-days+1,priorStart=currentStart-days,priorEnd=currentStart-1;
  const previous={amount:0,count:0},current={amount:0,count:0};
  const daily=Array.from({length:days},(_,index)=>({
    previous:{date:priorStart+index,amount:0,count:0},current:{date:currentStart+index,amount:0,count:0},
  }));
  const currencies=new Set<string>();
  const groups=new Map<string,{label:string,previous:number,current:number}>();
  for(const entry of source.data){
    if(entry.date<priorStart||entry.date>end)continue;
    if(entry.currency)currencies.add(entry.currency);
    const group=groups.get(entry.group)??{label:entry.group,previous:0,current:0};
    if(entry.date<currentStart){
      previous.amount=integer(previous.amount+entry.amount);previous.count++;
      const day=daily[entry.date-priorStart].previous;
      day.amount=integer(day.amount+entry.amount);day.count++;
      group.previous=integer(group.previous+entry.amount);
    }else{
      current.amount=integer(current.amount+entry.amount);current.count++;
      const day=daily[entry.date-currentStart].current;
      day.amount=integer(day.amount+entry.amount);day.count++;
      group.current=integer(group.current+entry.amount);
    }
    groups.set(entry.group,group);
  }
  if(currencies.size>1)throw Error("The comparison includes more than one currency. Filter the source to one currency before comparing.");
  const comparable=source.first<=priorStart&&source.last>=end&&previous.count>0&&current.count>0;
  const change=integer(current.amount-previous.amount);
  const breakdown=[...groups.values()].map(group=>({...group,change:integer(group.current-group.previous)}))
    .sort((a,b)=>Math.abs(b.change)-Math.abs(a.change)||a.label.localeCompare(b.label));
  return {current,previous,daily,change,percentage:previous.amount>0?change/previous.amount*100:undefined,
    breakdown,largestDrop:breakdown.filter(row=>row.change<0).reduce<(typeof breakdown)[number]|undefined>((biggest,row)=>!biggest||row.change<biggest.change?row:biggest,undefined),
    comparable,currency:[...currencies][0]??"",priorStart,priorEnd,currentStart,end,days};
}
export function salesMoney(cents:number) {
  const absolute=Math.abs(cents);
  return (cents<0?"−":"")+Math.trunc(absolute/100).toLocaleString("en-US")+"."+String(absolute%100).padStart(2,"0");
}

type Comparison=ReturnType<typeof compareSales>;
type AnalysisQuality=Omit<ReturnType<typeof salesEntries>,"data">;
type ReportOptions={metric:string;dateColumn:string;breakdown?:string;filter?:string;findings:string};
function exactCsvMoney(cents:number){
  const number=Math.abs(cents);
  // This value only ever contains digits, a known sign and a decimal point.
  // Keeping it as an exact decimal string avoids floating-point conversion.
  return {toString:()=>(cents<0?"-":"")+Math.trunc(number/100)+"."+String(number%100).padStart(2,"0")};
}
const safeReportText=(value:string)=>/^[\t\r\n]/u.test(value)?"'"+value:value;
export function salesReportCsv(result:Comparison,quality:AnalysisQuality,options:ReportOptions){
  const rows:unknown[][]=[["Section","Item","Previous date or range","Latest date or range","Previous amount","Latest amount","Recorded change","Previous rows","Latest rows","Currency","Note"]];
  const row=(section:string,item:string,previousDate:string,latestDate:string,previousAmount:number|undefined,latestAmount:number|undefined,change:number|undefined,previousRows:number|string,latestRows:number|string,note="")=>{
    rows.push([section,safeReportText(item),previousDate,latestDate,
      previousAmount===undefined?"":exactCsvMoney(previousAmount),latestAmount===undefined?"":exactCsvMoney(latestAmount),change===undefined?"":exactCsvMoney(change),
      previousRows,latestRows,safeReportText(result.currency),safeReportText(note)]);
  };
  row("Comparison",options.metric,dateLabel(result.priorStart)+" to "+dateLabel(result.priorEnd),dateLabel(result.currentStart)+" to "+dateLabel(result.end),
    result.previous.count?result.previous.amount:undefined,result.current.count?result.current.amount:undefined,result.comparable?result.change:undefined,result.previous.count,result.current.count,
    result.comparable?"Equal periods; recorded change only":"Coverage insufficient for a reliable comparison");
  const info=(item:string,note:string)=>row("Report details",item,"","",undefined,undefined,undefined,"","",note);
  info("Findings",options.findings);
  info("Date column",options.dateColumn);
  if(options.breakdown)info("Breakdown column",options.breakdown);
  if(options.filter)info("Applied filter",options.filter);
  info("Recorded date range",dateLabel(quality.first)+" to "+dateLabel(quality.last));
  info("Excluded rows",quality.filtered+" outside filter; "+quality.invalidDate+" invalid dates; "+quality.invalidAmount+" invalid amounts; "+quality.missingOrder+" missing order ID; "+quality.missingCurrency+" missing currency; "+quality.repeated+" repeated orders");
  for(const pair of result.daily){
    const {previous,current}=pair;
    row("Daily","Day "+(current.date-result.currentStart+1),dateLabel(previous.date),dateLabel(current.date),previous.count?previous.amount:undefined,
      current.count?current.amount:undefined,previous.count&&current.count&&Number.isSafeInteger(current.amount-previous.amount)?current.amount-previous.amount:undefined,
      previous.count,current.count,previous.count&&current.count?"":"No usable rows in one or both periods for this day");
  }
  if(options.breakdown)for(const group of result.breakdown)
    row("Breakdown",group.label,"","",group.previous,group.current,result.comparable?group.change:undefined,"","","Recorded totals only");
  return encodeCsv(rows);
}
