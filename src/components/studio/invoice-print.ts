import type {invoiceDocument} from "./invoice-pdf";

export function printInvoice(blocks:ReturnType<typeof invoiceDocument>){
 const frame=document.createElement("iframe");
 frame.setAttribute("title","Invoice print view");
 frame.setAttribute("aria-hidden","true");
 frame.tabIndex=-1;
 Object.assign(frame.style,{position:"fixed",left:"-10000px",top:"0",width:"850px",height:"1100px",border:"0"});
 document.body.append(frame);
 const target=frame.contentDocument, view=frame.contentWindow;
 if(!target?.body||!view){frame.remove();throw Error("The print view could not open in this browser.");}
 let timeout:number|undefined;
 const close=()=>{if(timeout)window.clearTimeout(timeout);frame.remove();};
 try{
  target.title="Invoice";
  target.documentElement.lang="en";
  const style=target.createElement("style");
  style.textContent="@page{size:A4;margin:15mm}body{font:12pt/1.45 system-ui,sans-serif;color:#15172b;margin:0}main{border-top:4px solid #302855;padding-top:12pt}h1,h2{break-after:avoid;color:#302855}h1{font-size:25pt}h2{font-size:15pt}p{margin:4pt 0;white-space:pre-wrap;overflow-wrap:anywhere;orphans:2;widows:2}section{margin-bottom:14pt}";
  target.head.append(style);
  const main=target.createElement("main");
  blocks.forEach((block,index)=>{
   const section=target.createElement("section"),title=target.createElement(index?"h2":"h1");
   title.textContent=block.title;
   section.append(title);
   for(const line of block.text){
    const p=target.createElement("p");p.textContent=line;section.append(p);
   }
   main.append(section);
  });
  target.body.replaceChildren(main);
  view.addEventListener("afterprint",close,{once:true});
  timeout=window.setTimeout(close,300_000);
  view.focus();
  view.print();
 }catch(error){close();throw error;}
}
