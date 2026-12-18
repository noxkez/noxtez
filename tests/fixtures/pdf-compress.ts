import {PDFDocument,PDFName,PDFString} from "pdf-lib";

export const selectableInvoiceText="Noxtez searchable invoice 1042";
export const invoiceLink="https://example.test/invoice/1042";
export const invoiceField="reviewer_1";

export async function searchableFormPdf({packed=false,signed=false}:{packed?:boolean;signed?:boolean}={}){
  const doc=await PDFDocument.create();
  doc.setTitle("Noxtez compression fixture");
  const page=doc.addPage([420,595]);page.drawText(selectableInvoiceText,{x:30,y:556,size:16});
  page.drawText("View invoice information",{x:30,y:530,size:12});
  const link=doc.context.obj({
    Type:"Annot",Subtype:"Link",Rect:[29,528,184,543],Border:[0,0,0],
    A:{S:"URI",URI:PDFString.of(invoiceLink)},
  });
  page.node.addAnnot(doc.context.register(link));
  const form=doc.getForm();
  for(let i=1;i<=20;i++){
    const field=form.createTextField("reviewer_"+i);
    field.setText("Approved by reviewer "+i);
    field.addToPage(page,{x:i%2?32:220,y:490-44*Math.floor((i-1)/2),width:160,height:22});
  }
  if(signed){
    // A marked byte-range is enough for the conservative refusal test; no signature is forged.
    doc.catalog.set(PDFName.of("Perms"),doc.context.obj({DocMDP:{Type:"Sig",ByteRange:[0,12,20,10]}}));
  }
  return doc.save({useObjectStreams:packed});
}
