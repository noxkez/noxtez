import type { Tool } from "@/lib/catalog";
import { numeric,outputFile,type ToolRequest,type ToolOutput } from "./types";
type Operation = {source:string;method:string};
function invoke(lib:unknown,name:string,args:unknown[]) {
  const fn = (lib as Record<string,(...args:unknown[])=>unknown>)[name];
  if (typeof fn !== "function") throw Error("Unavailable operation "+name);
  return fn(...args);
}
function stringify(value: unknown) {
  if (value instanceof Error) throw Error("Check input types and ranges. "+value.message);
  if (value===undefined || value===null) throw Error("No result. Check the input values.");
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw Error("Invalid date.");
    return [String(value.getFullYear()).padStart(4,"0"),String(value.getMonth()+1).padStart(2,"0"),String(value.getDate()).padStart(2,"0")].join("-");
  }
  if (typeof value==="object" && ("isNode" in value || "isFraction" in value || "isComplex" in value)) return String(value);
  if(typeof value==="number" && Number.isFinite(value) && !Number.isInteger(value))return String(+value.toPrecision(15));
  if (typeof value==="string") return value || "(empty text)";
  const result=JSON.stringify(value,(_key,v)=>{
    if (v instanceof Error || (typeof v==="number" && !Number.isFinite(v))) throw Error("No finite result. Check the input values and ranges.");
    return typeof v==="bigint"?String(v):v;
  },2);
  if (!result || result.length>2_000_000) throw Error("Try a smaller input.");
  return result;
}
function parsed(input:string, label:string) {
  try {
    return JSON.parse(input,(key,v)=>{
      if (["constructor","prototype","__proto__"].includes(key) || typeof v==="number" && (!Number.isFinite(v)||Math.abs(v)>1e15)) throw Error();
      return v;
    });
  } catch { throw Error("Enter valid JSON for "+label+". Use double quotes around strings."); }
}
function bound(ok:boolean,detail="Use smaller values or lists for this operation.") {
  if (!ok) throw Error(detail);
}
export async function runOperation(tool:Tool,{values,text}:ToolRequest,{source,method}:Operation):Promise<ToolOutput>{
  if(source==="barcode"){
    bound(new TextEncoder().encode(text).length<=1000,"Limit barcode data to 1,000 bytes.");
    const { toSVG } = await import("bwip-js/browser");
    try {
      const svg=toSVG({bcid:method,text,scale:2,padding:10,backgroundcolor:"FFFFFF"});
      return outputFile(tool.id+".svg",new Blob([svg],{type:"image/svg+xml"}));
    } catch(error){ throw Error("Check the barcode data. "+String(error).replace(/^Error: .*?: /,"").slice(0,180)); }
  }
  if(source==="unit"){
    const { unit }=await import("mathjs");
    const amount=numeric(values.amount,"Value",-1e100,1e100);
    const extra:Record<string,[number,string]>={"Guntha":[1089,"ft^2"],"Bigha (27225 sq ft)":[27225,"ft^2"],"Bigha (14400 sq ft)":[14400,"ft^2"],knots:[1852/3600,"m/s"],"ft lbf":[1.3558179483314,"N m"],cal:[4.184,"J"],kcal:[4184,"J"]};
    const [a,from]=extra[values.from]??[1,values.from], [b,to]=extra[values.to]??[1,values.to];
    const result=unit(amount*a,from).toNumber(to)/b;
    return {text:String(+result.toPrecision(13))+" "+values.to};
  }
  const args:unknown[]=[];
  for(const field of tool.fields??[]){
    const raw=values[field.key];
    if (field.type==="number") {
      const limit=/^((index|selection size|precision|order|trial|degree|count|times|length|digits?|rows|columns|places|period|timing|groups|start|end|sample size)\b)/i.test(field.label)?10000:1e12;
      args.push(numeric(raw,field.label,-limit,limit));
    } else if(field.type==="date"){
      const d=(await import("date-fns")).parseISO(raw);
      bound(/^\d{4}-\d{2}-\d{2}$/.test(raw) && !isNaN(+d),"Enter a valid date.");args.push(d);
    } else if(field.type==="json"){
            const list = raw.trim().split(/[,\s]+/);
      const obj=field.default.startsWith("[") && list.every(n=>n && Number.isFinite(Number(n)) && Math.abs(Number(n))<=1e15) ? list.map(Number) : parsed(raw,field.label);
      bound(obj && typeof obj==="object" && Array.isArray(obj)===field.default.startsWith("["),"Match the example structure for "+field.label+".");
      if(source==="date" || field.label==="Dates"){
        const { parseISO }=await import("date-fns");
        const toDate=(v:string)=>{const d=parseISO(v);bound(!isNaN(+d),"Use dates like 2026-06-12.");return d;};
        if(Array.isArray(obj)){args.push(obj.map(toDate));continue;}
        if("start" in obj || "end" in obj) {
          obj.start=toDate(obj.start); obj.end=toDate(obj.end);
          bound(!method.startsWith("each")||Math.abs(+obj.end- +obj.start)<=3660*86400000,"Use a range of up to ten years.");
        }
      }
      args.push(obj);
    } else args.push(field.type==="choice"?raw==="true":raw);
  }
  const [a,b,c]=args.map(Number);
  const size=Array.isArray(args[0])?args[0].length:0;
  let answer:unknown;
  switch(source) {
    case "sheet":{
      if(/^(EXPAND|REPT|BASE|FACT|FACTDOUBLE|COMBIN|COMBINA|PERMUT|PERMUTATIONA|BINOMDIST|CRITBINOM|BESSEL.|DB|DDB|CUMIPMT|CUMPRINC|MULTINOMIAL|ROMAN|GCD|LCM|HYPGEOMDIST|NEGBINOMDIST|POISSONDIST)$/.test(method)){
        for(const v of args.flat(3))if(typeof v==="number")bound(Math.abs(v)<=10000000);
        if(method==="EXPAND")bound(b>0&&c>0&&b*c<=20000&&Number.isInteger(b)&&Number.isInteger(c));
        else if(method==="REPT")bound(b*String(args[0]).length<=200000 && b>=0);
        else if(/^(DB|DDB|CUMIPMT|CUMPRINC)$/.test(method)) bound(args.slice(3).every(v=>Number(v)<=2000));
        else if(!/^(GCD|LCM)$/.test(method))bound(args.flat(2).every(v=>typeof v!=="number"||Math.abs(v)<=10000));
      }
      if(method==="UNIQUE"){
        bound(Array.isArray(args[0]),"Provide a list of values.");
        answer=Array.from(new Set((args[0] as unknown[]).flat()));break;
      }
      const lib=await import("@formulajs/formulajs");
      if(/^D(AVERAGE|COUNT|COUNTA|GET|MAX|MIN|PRODUCT|STDEV|STDEVP|SUM|VAR|VARP)$/.test(method)) {
        for(const index of [0,2]) {
          const rows=args[index] as unknown[][];
          bound(rows.length>=2 && rows.every(r=>Array.isArray(r)&&r.length===rows[0].length),"Use a header and equally sized rows.");
          args[index]=rows[0].map((_,i)=>rows.map(r=>r[i]));
        }
      }
      answer=invoke(lib,method,args);break;
    }
    case "math":{
      if(method==="composition")bound(a>=0&&a<=100&&b>=0&&b<=100&&Number.isInteger(a)&&Number.isInteger(b));
      if(method==="pow")bound(Number.isInteger(b)&&Math.abs(b)<=1000);
      if(method==="setPowerset")bound(size<=12);
      if(/^(kron|setCartesian)$/.test(method))bound((args[0] as unknown[]).flat().length*(args[1] as unknown[]).flat().length<=10000);
      if(method==="reshape")bound(Array.isArray(args[1])&&args[1].length<=5&&args[1].every(v=>Number.isInteger(v)&&v>0&&v<=1000)&&args[1].reduce((x,y)=>x*y,1)<=10000);
      if(/^(stirlingS2|bellNumbers|catalan|composition|fibonacci)$/.test(method))bound(a>=0&&a<=100&&Number.isInteger(a));
      if(/^(rationalize|simplify|derivative)$/.test(method)){
        bound(/^[a-z0-9+\-*/^()., ]{1,120}$/i.test(String(args[0])) && !/\^\s*\d{3}/.test(String(args[0])),"Use a short arithmetic expression with small exponents.");
      }
      const math=await import("mathjs");
      const matrix=args[0] as number[][];
      if(method==="slu") args[0]=math.sparse(matrix);
      if(method==="adjoint"){
        bound(size>0&&size<=8&&matrix.every(row=>row.length===size),"Use a square matrix up to 8 by 8.");
        answer=matrix.map((r,i)=>r.map((_,j)=>size===1?1:(-1)**(i+j)*Number(math.det(matrix.filter((_,k)=>k!==j).map(row=>row.filter((_,k)=>k!==i))))));
      } else if(method==="prod"){
        bound((b===0||b===1)&&matrix.every(r=>r.length===matrix[0].length),"Use a rectangular matrix and axis 0 or 1.");
        answer=(b===0?math.transpose(matrix):matrix).map(r=>math.prod(r));
      } else if(method==="primeFactors"){
        bound(Number.isSafeInteger(a)&&a>=2,"Enter an integer of 2 or more.");
        const factors=[];let n=a;
        for(let d=2;d*d<=n;d++)while(n%d===0){factors.push(d);n/=d;}
        if(n>1)factors.push(n);answer=factors;
      } else if(method==="fibonacci"){
        let x=BigInt(0),y=BigInt(1);for(let i=0;i<a;i++)[x,y]=[y,x+y];answer=String(x);
      } else if(method==="iqr")answer=(await import("simple-statistics")).interquartileRange(args[0] as number[]);
      else answer=invoke(math,method,args);break;
    }
    case "stats":{
      if(method==="permutationsHeap")bound(size<=7);
      if(method.startsWith("combinations"))bound(size<=12 && b>0 && b<=5 && Number.isInteger(b));
      if(/^(chunk|ckmeans|ckmeansBreaks|equalIntervalBreaks|jenks)$/.test(method))bound(b>0&&b<=100&&Number.isInteger(b));
      if(method==="binomialDistribution"||method==="poissonDistribution")bound(a>=0&&a<=500);
      answer=invoke(await import("simple-statistics"),method,args);break;
    }
    case "geo":{
      const turf=await import("@turf/turf");
      if(method.endsWith("Grid")){
        const [x,y,u,v]=args[0] as number[];
        const height=method==="rectangleGrid"?c:b;
        bound([x,y,u,v].every(Number.isFinite)&&x<u&&y<v&&b>0&&height>0&&Math.abs(y)<85&&Math.abs(v)<85&&u-x<100&&(u-x)*112/b<50&&(v-y)*112/height<50,"Use a smaller bounding box or larger cells.");
      }
      if(method==="lineChunk")bound(b>0&&turf.length(args[0] as Parameters<typeof turf.length>[0])/b<=500,"Choose a positive distance producing at most 500 pieces.");
      if(method==="tesselate")args[0]=turf.feature(args[0] as Parameters<typeof turf.feature>[0]);
      answer=invoke(turf,method,args);break;
    }
    case "date":{
      const dates=await import("date-fns");
      // These controls represent discrete calendar values. date-fns otherwise
      // normalizes invalid positions into another day, week, or year.
      if(["addBusinessDays","addDays","addMonths","addISOWeekYears"].includes(method))
        bound(Number.isInteger(b),"Enter a whole number for the calendar offset.");
      if(method==="nextDay"||method==="previousDay")
        bound(Number.isInteger(b)&&b>=0&&b<=6,"Enter a weekday from 0 (Sunday) to 6 (Saturday).");
      if(method==="setDayOfYear"){
        const days=dates.getDaysInYear(args[0] as Date);
        bound(Number.isInteger(b)&&b>=1&&b<=days,"Enter a day of year from 1 to "+days+" for the selected year.");
      }
      if(method==="setISOWeek"){
        const weeks=dates.getISOWeeksInYear(args[0] as Date);
        const year=dates.getISOWeekYear(args[0] as Date);
        bound(Number.isInteger(b)&&b>=1&&b<=weeks,"Enter a week from 1 to "+weeks+" for ISO week year "+year+".");
      }
      answer=invoke(dates,method,args);
      if(Array.isArray(answer)) answer=answer.map(stringify);
      break;
    }
    case "validate":{
      bound(String(args[0]).trim().length>0,"Enter a value to check.");
      const ok=invoke((await import("validator")).default,method,args);
      answer=ok?"Valid format":"Does not match the expected format";break;
    }
  }
  return {text:stringify(answer)};
}
