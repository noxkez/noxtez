"use client";
import {readUtf8File} from "@/lib/files";
import {useEffect,useState,useRef} from "react";
import InvoiceMaker from "./invoice-maker";
import CsvFileBatch from "./csv-file-batch";
import {parseCsv,encodeCsv} from "@/engine/csv";
import {type EditorProps,save,errorText,saveCanvas} from "./common";

function Archive({id,files}:EditorProps){
 const [entries,setEntries]=useState<Record<string,Uint8Array>>({}),[issue,setIssue]=useState(""),[busy,setBusy]=useState(false);
 const unpack=id==="zip-extract";
 useEffect(()=>{
   if(!unpack)return;
   setBusy(true);
   void (async()=>{
     const {unzipSync}=await import("fflate");
     let size=0,n=0;
     const result=unzipSync(new Uint8Array(await files[0].arrayBuffer()),{filter:entry=>{
       size+=entry.originalSize;
       if(++n>500||size>80_000_000)throw Error("Limit exceeded. Use 500 entries and 80 MB expanded or less.");
       return !entry.name.endsWith("/")&&!entry.name.split(/[\\/]/).some(p=>["..","__proto__","constructor","prototype"].includes(p));
     }});
     if(!Object.keys(result).length)throw Error("No supported files in this ZIP.");
     setEntries(result);
   })().catch(e=>setIssue(errorText(e))).finally(()=>setBusy(false));
 },[files,unpack]);
 async function zip(){
   setBusy(true);setIssue("");
   try{
     const {zip}=await import("fflate");
     const data:Record<string,Uint8Array>=Object.create(null);
     for(const f of files){
       const name=f.name.replace(/[\\/]/g,"_");
       let k=name,i=1;while(Object.hasOwn(data,k)||["__proto__","constructor","prototype","..","."].includes(k))k="("+(++i)+") "+name;
       data[k]=new Uint8Array(await f.arrayBuffer());
     }
     const bytes=await new Promise<Uint8Array>((resolve,reject)=>zip(data,(e,b)=>e?reject(e):resolve(b)));
     save("archive.zip",new Blob([new Uint8Array(bytes)],{type:"application/zip"}));
   }catch(e){setIssue(errorText(e));}finally{setBusy(false);}
 }
 return <div className="studio-stack">{unpack?Object.entries(entries).map(([name,bytes])=><div className="copy-line" key={name}><b>{name}</b><button className="button button-outline" onClick={()=>save(name.split(/[\\/]/).pop()!,new Blob([new Uint8Array(bytes)]))}>Save file</button></div>):<>
 {files.map((f,i)=><div className="copy-line" key={i}>{f.name}<b>{f.size.toLocaleString()} bytes</b></div>)}
 <button className="button button-primary" disabled={busy} onClick={()=>void zip()}>Download ZIP</button></>}
 {busy&&<p role="status">Processing archive…</p>}{issue&&<p role="alert">{issue}</p>}</div>;
}
function Table({id,files}:EditorProps){
 const [source,setSource]=useState("Month,Orders\nJan,120\nFeb,175\nMar,130\nApr,209");
 const [entry,setEntry]=useState(""),[issue,setIssue]=useState(""),[chart,setChart]=useState("Bar");
 const ref=useRef<HTMLCanvasElement>(null);
 const visual=id==="chart-studio",toPdf=id==="csv-pdf";
 let headers:string[]=[],data:string[][]=[],problem="";
 try{
   const parsed=parseCsv(source);headers=parsed.headers;data=parsed.data;
   if(headers.length>50||data.length>2000||data.length*headers.length>20000)throw Error("Use up to 50 columns, 2,000 rows and 20,000 cells.");
   if(visual&&(!data.length||data.length>40||data.some(r=>!r[1]?.trim()||!Number.isFinite(Number(r[1])))))throw Error("Provide up to 40 rows with numeric values in column two.");
 }catch(e){problem=errorText(e);}
 useEffect(()=>{if(files[0])void readUtf8File(files[0]).then(setSource).catch(e=>{setSource("");setIssue(errorText(e));});},[files]);
 useEffect(()=>{
   if(!visual||!ref.current||problem)return;
   const ctx=ref.current.getContext("2d")!;ctx.fillStyle="#faf7ed";ctx.fillRect(0,0,1200,700);
   ctx.fillStyle="#222";ctx.font="bold 30px Arial";ctx.fillText(headers[1],50,49,1100);
   const vals=data.map(x=>Number(x[1])),max=Math.max(0,...vals),min=Math.min(0,...vals),scale=484/(max-min||1),span=1100/data.length;
   const y=(v:number)=>86+(max-v)*scale;
   ctx.fillStyle="#988b85";ctx.fillRect(48,y(0),1104,2);
   ctx.strokeStyle="#6945ca";ctx.lineWidth=5;ctx.beginPath();
   data.forEach(([label],i)=>{
     const x=50+(i+.5)*span,vy=y(vals[i]);ctx.fillStyle="#6945ca";
     if(chart==="Bar")ctx.fillRect(x-span*.34,vy,span*.68,y(0)-vy);
     else{ctx.lineTo(x,vy);ctx.fillRect(x-6,vy-6,12,12);}
     ctx.textAlign="center";ctx.fillStyle="#24202b";ctx.font="22px Arial";ctx.fillText(String(vals[i]),x,vy-10,span*.88);ctx.fillText(label,x,634,span*.88);
   });
   if(chart==="Line")ctx.stroke();ctx.textAlign="left";
 },[source,chart,visual,problem]);
 function rowUpdate(rows:string[][]){setSource([headers,...rows].map(row=>row.map(v=>'"'+v.replaceAll('"','""')+'"').join(",")).join("\n"));}
 const view=data.map((r,i)=>({r,i})).filter(({r})=>r.join(" ").toLowerCase().includes(entry.toLowerCase()));
 async function print(){
  try{
   const {jsPDF}=await import("jspdf"),{autoTable}=await import("jspdf-autotable");const pdf=new jsPDF({orientation:"landscape"});
   autoTable(pdf,{head:[headers],body:data,horizontalPageBreak:true,styles:{fontSize:9}});pdf.save("table.pdf");
  }catch(e){setIssue(errorText(e));}
 }
 return <div className="studio-stack">
   <label className="field">CSV with header row<textarea maxLength={1000000} rows={5} value={source} onChange={e=>setSource(e.target.value)}/></label>
   {issue||problem?<p role="alert">{issue||problem}</p>:visual?<><div className="visual-row">{["Bar","Line"].map(mode=><button key={mode} className="button button-outline" aria-pressed={chart===mode} onClick={()=>setChart(mode)}>{mode}</button>)}</div>
   <canvas ref={ref} width={1200} height={700} aria-label="Chart preview" className="chart-preview"/><button className="button button-primary" onClick={()=>saveCanvas(ref.current!,"chart.png")}>Save chart</button></>:<>
    {!toPdf&&<div className="visual-row"><label className="field grow">Filter rows<input value={entry} onChange={e=>setEntry(e.target.value)}/></label><button className="button button-outline" onClick={()=>rowUpdate([...data,headers.map(()=>"")])}>Add row</button></div>}
    <div className="sheet-scroll"><table><thead><tr>{headers.map((h,i)=><th key={i}><button onClick={()=>rowUpdate([...data].sort((a,b)=>a[i].localeCompare(b[i],undefined,{numeric:true})))}>{h} · sort</button></th>)}</tr></thead>
    <tbody>{view.slice(0,100).map(({r,i})=><tr key={i}>{r.map((v,j)=><td key={j}>{toPdf?v:<input aria-label={headers[j]+" row "+(i+1)} value={v} onChange={e=>{data[i][j]=e.target.value;rowUpdate(data);}}/>}</td>)}{!toPdf&&<td><button onClick={()=>rowUpdate(data.filter((_,k)=>k!==i))}>Remove</button></td>}</tr>)}</tbody></table></div>
    <small>Showing {Math.min(view.length,100)} of {view.length} matching rows. All matches are exported.</small>
    <button className="button button-primary" onClick={()=>toPdf?void print():save("table.csv",encodeCsv([headers,...view.map(x=>x.r)]))}>{toPdf?"Download PDF":"Download CSV"}</button>
   </>}
 </div>;
}
function Printable({id,files}:EditorProps){
 const textOnly=id==="text-to-pdf",receipt=id==="receipt-maker",quote=id==="quote-maker";
 const title=receipt?"Receipt":quote?"Quotation":"Invoice";
 const [text,type]=useState(""),[err,issue]=useState(""),[rows,setRows]=useState([["", "1","0"]]),[tax,setTax]=useState(0);
 const [currency,money]=useState("INR");
 useEffect(()=>{if(files[0])void readUtf8File(files[0]).then(type).catch(e=>{type("");issue(errorText(e));});},[files]);
 const net=rows.reduce((total,[,q,p])=>total+Number(q)*Number(p),0);
 const amount=currency+" "+(net*(1+tax/100)).toFixed(2);
 async function submit(form:HTMLFormElement){
   issue("");
   try{
    const {jsPDF}=await import("jspdf");const pdf=new jsPDF(),fd=new FormData(form);
    const get=(key:string)=>String(fd.get(key)??"").trim();
    if(textOnly){
      if(!text.trim()||text.length>50000)throw Error("Enter up to 50,000 characters.");
      if(/[^\u0009\u000a\u000d\u0020-\u00ff]/.test(text))throw Error("The standard PDF font supports Latin text. Remove unsupported symbols.");
      pdf.setFontSize(11);const lines=pdf.splitTextToSize(text,176) as string[];
      lines.forEach((line,i)=>{if(i&&i%43===0)pdf.addPage();pdf.text(line,17,20+(i%43)*6);});
    }else{
      const {autoTable}=await import("jspdf-autotable");
      pdf.setFontSize(26);pdf.setTextColor("#5431ae");pdf.text(title,16,24);
      pdf.setTextColor("#211f2a");pdf.setFontSize(11);
      ["Reference  "+get("number"),"Date  "+get("date"),"From  "+get("by"),"For  "+get("to"),(receipt?"Payment method  ":"Valid until  ")+get("terms")].slice(0,receipt||quote?5:4).forEach((line,i)=>pdf.text(line,16,36+i*7,{maxWidth:176}));
      autoTable(pdf,{startY:75,head:[["Item","Qty","Rate","Line total"]],body:rows.map(([name,q,p])=>[name,q,p,(+q*+p).toFixed(2)]),foot:[["Tax",tax+"%","",(net*tax/100).toFixed(2)],[receipt?"Paid":"Total","","",amount]],showFoot:"lastPage",headStyles:{fillColor:"#6045bd"},footStyles:{fillColor:"#342952"}});
      const y=(pdf as unknown as {lastAutoTable:{finalY:number}}).lastAutoTable.finalY+12;
      if(y>248)pdf.addPage();pdf.text(get("notes"),16,y>248?24:y,{maxWidth:176});
    }
    pdf.save(id+".pdf");
   }catch(e){issue(errorText(e));}
 }
 return <form className="studio-stack" onSubmit={e=>{e.preventDefault();void submit(e.currentTarget);}}>
 {textOnly?<label className="field">Document text<textarea rows={12} required maxLength={50000} value={text} onChange={e=>type(e.target.value)}/></label>:<>
  <div className="field-grid">{[["by","Your business"],["to","Customer"],["number","Reference"],["date","Issue date"],...(receipt||quote?[["terms",receipt?"Payment method":"Valid until"]]:[])].map(([key,name])=><label className="field" key={key}>{name}<input name={key} type={key==="date"||key==="terms"&&quote?"date":"text"} required maxLength={48} defaultValue={key==="date"?new Date().toISOString().slice(0,10):key==="number"?"001":""}/></label>)}</div>
  {rows.map((row,i)=><div className="visual-row" key={i}>{row.map((v,j)=><label className="field grow" key={j}>{["Item","Quantity","Rate"][j]}<input value={v} type={j?"number":"text"} min={j===1?.01:0} max={1e9} step=".01" required maxLength={80} onChange={e=>setRows(rows.map((r,k)=>k!==i?r:r.map((x,l)=>l===j?e.target.value:x)))}/></label>)}
  {rows.length>1&&<button type="button" className="button button-outline" onClick={()=>setRows(rows.filter((_,j)=>i!==j))}>Remove</button>}</div>)}
  <div className="visual-row"><button type="button" className="button button-outline" disabled={rows.length>=100} onClick={()=>setRows([...rows,["","1","0"]])}>Add item</button>
   <label className="field">Tax (%)<input type="number" min={0} max={100} step=".01" value={tax} onChange={e=>setTax(+e.target.value)}/></label>
   <label className="field">Currency<select value={currency} onChange={e=>money(e.target.value)}>{["INR","USD","EUR","GBP","CAD","AUD","JPY","AED"].map(c=><option key={c}>{c}</option>)}</select></label><h2>{amount}</h2></div>
   <label className="field">Notes<textarea name="notes" maxLength={250} rows={2}/></label>
 </>}
 <button className="button button-primary">Download PDF</button>{err&&<p role="alert">{err}</p>}
 </form>;
}
export default function Files(props:EditorProps){
 if(props.id==="invoice-maker")return <InvoiceMaker/>;
 if(props.id==="csv-split"||props.id==="csv-append")return <CsvFileBatch {...props}/>;
 if(props.id.startsWith("zip-"))return <Archive {...props}/>;
 if(props.id.startsWith("csv-")||props.id==="chart-studio")return <Table {...props}/>;
 return <Printable {...props}/>;
}
