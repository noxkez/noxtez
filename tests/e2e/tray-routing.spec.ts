import {expect,test,type Page} from "@playwright/test";
import {strToU8,zipSync} from "fflate";

function officeFixture(kind:"xlsx"|"docx") {
  const spreadsheet = kind==="xlsx";
  const document = spreadsheet ? "xl/workbook.xml" : "word/document.xml";
  const m = "http://schemas.openxmlformats.org/";
  const office = m+"officeDocument/2006/relationships";
  const rels = (type:string,target:string)=>'<Relationships xmlns="'+m+'package/2006/relationships"><Relationship Id="rId1" Type="'+office+"/"+type+'" Target="'+target+'"/></Relationships>';
  const type = spreadsheet ? "spreadsheetml.sheet.main" : "wordprocessingml.document.main";
  const entries:Record<string,string>={
    "[Content_Types].xml":'<Types xmlns="'+m+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/'+document+'" ContentType="application/vnd.openxmlformats-officedocument.'+type+'+xml"/></Types>',
    "_rels/.rels":rels("officeDocument",document),
  };
  if(spreadsheet){
    const ns=m+"spreadsheetml/2006/main";
    entries["[Content_Types].xml"]=entries["[Content_Types].xml"].replace("</Types>",'<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
    entries[document]='<workbook xmlns="'+ns+'" xmlns:r="'+office+'"><sheets><sheet name="Inventory" sheetId="1" r:id="rId1"/></sheets></workbook>';
    entries["xl/_rels/workbook.xml.rels"]=rels("worksheet","worksheets/sheet1.xml");
    entries["xl/worksheets/sheet1.xml"]='<worksheet xmlns="'+ns+'"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Parts</t></is></c></row><row r="2"><c r="A2"><v>42</v></c></row></sheetData></worksheet>';
  }else entries[document]='<w:document xmlns:w="'+m+'wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>This text came from the Word file.</w:t></w:r></w:p><w:sectPr/></w:body></w:document>';
  return {
    name:spreadsheet?"inventory.xlsx":"draft.docx",
    mimeType:"application/vnd.openxmlformats-officedocument."+(spreadsheet?"spreadsheetml.sheet":"wordprocessingml.document"),
    buffer:Buffer.from(zipSync(Object.fromEntries(Object.entries(entries).map(([name,xml])=>[name,strToU8(xml)])))),
  };
}
const csv = {name:"sales.csv",mimeType:"text/csv",buffer:Buffer.from("Product,Units\nPens,15\n")};
const html = {name:"bg3d.html",mimeType:"text/html",buffer:Buffer.from("<!doctype html><html><body><p>Background</p><script>window.__noxtezFixtureRan=true</script></body></html>")};

async function openTray(page:Page) {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
  return page.getByLabel("Choose files",{exact:true});
}

test("HTML drop recommends an HTML tool, not only ZIP Creator",async({page})=>{
  const picker=await openTray(page);
  await picker.setInputFiles(html);
  const drop=page.locator(".launchpad");
  await expect(drop.getByText("bg3d.html",{exact:true})).toBeVisible();
  const formatter=drop.getByRole("button",{name:/HTML Formatter/i});
  await expect(formatter).toBeVisible();
  await expect(drop.getByRole("button",{name:"CSV Studio",exact:true})).toHaveCount(0);
  await formatter.click();
  await expect(page).toHaveURL(/\/tools\/html-format$/);
  await expect(page.locator(".visual-studio textarea").first()).toHaveValue(/Background/);
  await page.getByRole("button",{name:"Run tool",exact:true}).click();
  await expect(page.locator(".visual-studio pre")).toContainText("Background");
  expect(await page.evaluate(()=>Reflect.get(window,"__noxtezFixtureRan"))).toBeUndefined();
});

test("mixed files have file-scoped recommendations and keyboard-accessible removal on a phone",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const picker=await openTray(page);
  const spreadsheet=officeFixture("xlsx"), word=officeFixture("docx");
  await picker.setInputFiles([csv,spreadsheet,word]);
  const row=(name:string)=>page.getByRole("group",{name:"Tools for "+name,exact:true});
  await expect(row(csv.name).getByRole("button",{name:"CSV Studio",exact:true})).toBeVisible();
  await expect(row(spreadsheet.name).getByRole("button",{name:/XLSX.*CSV|Excel.*CSV/i})).toBeVisible();
  await expect(row(word.name).getByRole("button",{name:/DOCX.*Text|Word.*Text/i})).toBeVisible();
  await expect(row(word.name).getByRole("button",{name:"CSV Studio",exact:true})).toHaveCount(0);
  const remove=page.getByRole("button",{name:"Remove "+spreadsheet.name,exact:true});
  await remove.focus();
  await remove.press("Enter");
  await expect(row(spreadsheet.name)).toHaveCount(0);
  await expect(row(csv.name)).toBeVisible();
  await expect(row(word.name)).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

for(const kind of ["xlsx","docx"] as const)test("Office recommendation stages only its corresponding "+kind+" file",async({page})=>{
  const picker=await openTray(page);
  const file=officeFixture(kind);
  await picker.setInputFiles([csv,file]);
  const recommendation=page.getByRole("group",{name:"Tools for "+file.name,exact:true}).getByRole("button",{
    name:kind==="xlsx"?/XLSX.*CSV|Excel.*CSV/i:/DOCX.*Text|Word.*Text/i,
  });
  await recommendation.click();
  const slug=kind==="xlsx"?"xlsx-to-csv":"docx-text-extractor";
  await expect(page).toHaveURL(new RegExp("/tools/"+slug+"$"));
  const loader=page.locator(".visual-loader");
  await expect(loader.getByText(file.name,{exact:true})).toBeVisible();
  await expect(loader.getByText(csv.name,{exact:true})).toHaveCount(0);
});
