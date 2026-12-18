import {expect,test,type Page} from "@playwright/test";
import {strToU8,zipSync} from "fflate";
import {readFile} from "node:fs/promises";

const base="http://schemas.openxmlformats.org/";
const docNs=base+"wordprocessingml/2006/main";
const sheetNs=base+"spreadsheetml/2006/main";
const relNs=base+"officeDocument/2006/relationships";

function makeFile(format:"docx"|"xlsx", entries:Record<string,string>){
  const word=format==="docx";
  const path=word?"word/document.xml":"xl/workbook.xml";
  const contentType="application/vnd.openxmlformats-officedocument."+(word?"wordprocessingml.document":"spreadsheetml.sheet");
  return {name:"local."+format,mimeType:contentType,buffer:Buffer.from(zipSync(Object.fromEntries(Object.entries({
    "[Content_Types].xml":'<Types xmlns="'+base+'package/2006/content-types"><Override PartName="/'+path+'" ContentType="'+contentType+'.main+xml"/></Types>',
    ...entries,
  }).map(([name,xml])=>[name,strToU8(xml)]))))};
}

async function open(page:Page,slug:string,file:ReturnType<typeof makeFile>){
  await page.goto("/tools/"+slug);
  await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
  await page.getByLabel("Open local file",{exact:true}).setInputFiles(file);
}

test("Word extracts inert body text with paragraph breaks, tabs, and real TXT download",async({page})=>{
  const file=makeFile("docx",{"word/document.xml":'<w:document xmlns:w="'+docNs+'"><w:body><w:p><w:r><w:t>&lt;script&gt;alert(1)&lt;/script&gt;</w:t><w:tab/><w:t>kept</w:t><w:br/><w:t>line</w:t></w:r><w:del><w:r><w:delText>deleted</w:delText></w:r></w:del></w:p><w:p><w:r><w:t>Paragraph 2</w:t></w:r></w:p></w:body></w:document>'});
  await open(page,"docx-text-extractor",file);
  const expected="<script>alert(1)</script>\tkept\nline\nParagraph 2";
  await expect(page.getByRole("textbox",{name:"Document body text"})).toHaveValue(expected);
  const [download]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:"Download TXT"}).click()]);
  expect(await readFile(await download.path(),"utf8")).toBe(expected);
});

test("Excel switches sheets and downloads escaped text with cached numeric values",async({page})=>{
  const file=makeFile("xlsx",{
    "xl/workbook.xml":'<workbook xmlns="'+sheetNs+'" xmlns:r="'+relNs+'"><sheets><sheet name="Inventory" sheetId="1" r:id="rId1"/><sheet name="Costs" sheetId="2" r:id="rId2"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels":'<Relationships xmlns="'+base+'package/2006/relationships"><Relationship Id="rId1" Type="'+relNs+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+relNs+'/worksheet" Target="/xl/worksheets/sheet2.xml"/></Relationships>',
    "xl/sharedStrings.xml":'<sst xmlns="'+sheetNs+'"><si><r><t>Shared </t></r><r><t>heading</t></r></si></sst>',
    "xl/worksheets/sheet1.xml":'<worksheet xmlns="'+sheetNs+'"><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c></row></sheetData></worksheet>',
    "xl/worksheets/sheet2.xml":'<worksheet xmlns="'+sheetNs+'"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>=literal</t></is></c><c r="C1"><f>1-8</f><v>-7</v></c><c r="D1"><f>99</f></c></row></sheetData></worksheet>',
  });
  await open(page,"xlsx-to-csv",file);
  const table=page.getByRole("table",{name:"Worksheet data"});
  await expect(table.getByRole("cell",{name:"Shared heading",exact:true})).toBeVisible();
  await page.getByRole("combobox",{name:"Worksheet"}).selectOption({label:"Costs"});
  await expect(table.getByRole("cell",{name:"-7",exact:true})).toBeVisible();
  await expect(table.getByRole("cell",{name:"99",exact:true})).toHaveCount(0);
  const [download]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:"Download CSV"}).click()]);
  expect(await readFile(await download.path(),"utf8")).toBe("'=literal,,-7");
});

test("Word refuses XML declarations that define external entities",async({page})=>{
  await open(page,"docx-text-extractor",makeFile("docx",{"word/document.xml":'<!DOCTYPE document SYSTEM "https://example.invalid/external"><document xmlns="'+docNs+'"><body/></document>'}));
  await expect(page.locator(".visual-studio").getByRole("alert")).toContainText("not supported");
  await expect(page.getByRole("button",{name:"Download TXT"})).toHaveCount(0);
});
