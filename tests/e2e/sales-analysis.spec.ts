import {readFile} from "node:fs/promises";
import {expect,test,type Page} from "@playwright/test";
import {strToU8,zipSync} from "fflate";

async function open(page:Page,file:{name:string,mimeType:string,buffer:Buffer}){
  await page.goto("/tools/sales-analysis");
  await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
  await page.getByLabel("Open local file",{exact:true}).setInputFiles(file);
  return page.getByRole("region",{name:"Sales comparison"});
}
test("Shopify report explains observed declines on mobile without attributing a cause",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const file={name:"shopify-report.csv",mimeType:"text/csv",buffer:Buffer.from("Day,Product title,Net sales,Currency\n2026-04-01,Tea,120.00,USD\n2026-04-02,Coffee,80.00,USD\n2026-04-03,Tea,25.00,USD\n2026-04-04,Coffee,85.00,USD")};
  const report=await open(page,file);
  await expect(page.getByRole("combobox",{name:/^Amount column/})).toHaveValue("2");
  await page.getByRole("button",{name:"Analyze sales",exact:true}).click();
  await expect(report).toContainText("Net sales fell by 90.00 USD (45.0%)");
  await expect(report).toContainText("biggest recorded decrease was Tea (95.00 USD)");
  await expect(page.getByRole("region",{name:"Sales breakdown by group"})).toContainText("−95.00 USD");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test("Tally CSV keeps only Sales vouchers and compares explicitly selected Credit values",async({page})=>{
  const file={name:"tally-sales.csv",mimeType:"application/vnd.ms-excel",buffer:Buffer.from("Date;Particulars;Vch Type;Vch No.;Debit;Credit\n1-Apr-26;North;Sales;001;;1,25,000.00\n1-Apr-26;North;Receipt;002;;50,000.00\n2-Apr-26;South;Sales;003;;98,000.50")};
  const report=await open(page,file);
  await expect(page.getByLabel("Keep rows matching this value")).toHaveValue("Sales");
  await page.getByRole("combobox",{name:/^Amount column/}).selectOption({label:"Credit"});
  await page.getByRole("button",{name:"Analyze sales",exact:true}).click();
  await expect(report).toContainText("Credit fell by 26,999.50 (21.6%)");
  await report.getByText("Data quality and assumptions",{exact:true}).click();
  await expect(report).toContainText("1 rows outside your filter");
});

test("Excel sheet selection and Excel serial-date mapping produce a real comparison",async({page})=>{
  const base="http://schemas.openxmlformats.org/";
  const sheetNs=base+"spreadsheetml/2006/main",rel=base+"officeDocument/2006/relationships";
  const mimeType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const entries={
    "[Content_Types].xml":'<Types xmlns="'+base+'package/2006/content-types"><Override PartName="/xl/workbook.xml" ContentType="'+mimeType+'.main+xml"/></Types>',
    "xl/workbook.xml":'<workbook xmlns="'+sheetNs+'" xmlns:r="'+rel+'"><sheets><sheet name="Sales" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels":'<Relationships xmlns="'+base+'package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/worksheets/sheet1.xml":'<worksheet xmlns="'+sheetNs+'"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Date</t></is></c><c r="B1" t="inlineStr"><is><t>Sales</t></is></c></row><row r="2"><c r="A2"><v>45292</v></c><c r="B2"><v>100</v></c></row><row r="3"><c r="A3"><v>45293</v></c><c r="B3"><v>75</v></c></row></sheetData></worksheet>',
  };
  const report=await open(page,{name:"small-shop.xlsx",mimeType,buffer:Buffer.from(zipSync(Object.fromEntries(Object.entries(entries).map(([path,xml])=>[path,strToU8(xml)]))))});
  await expect(page.getByRole("combobox",{name:/^Worksheet/})).toHaveValue("0");
  await page.getByRole("combobox",{name:/^Date format/}).selectOption("excel");
  await page.getByLabel("Days in each period",{exact:true}).fill("1");
  await page.getByRole("button",{name:"Analyze sales",exact:true}).click();
  await expect(report).toContainText("Sales fell by 25.00 (25.0%)");
  await expect(report).toContainText("2024-01-02");
});

test("daily chart keeps absent observations as gaps and downloads exact comparison CSV",async({page})=>{
  await page.setViewportSize({width:360,height:780});
  const file={name:"daily.csv",mimeType:"text/csv",buffer:Buffer.from("Day,Product,Net sales,Currency\n2026-04-01,Tea,100.00,USD\n2026-04-03,Tea,130.00,USD\n2026-04-04,Tea,-12.34,USD\n2026-04-05,Tea,0.00,USD\n2026-04-06,Coffee,102.15,USD")};
  const report=await open(page,file);
  await page.getByLabel("Days in each period",{exact:true}).fill("3");
  await page.getByRole("button",{name:"Analyze sales",exact:true}).click();
  const chart=report.getByRole("img",{name:"Daily recorded amounts across the previous and latest periods"});
  await expect(chart).toBeVisible();
  await expect(chart.locator('[data-series="previous"]')).toHaveCount(2);
  await expect(chart.locator('[data-series="current"]')).toHaveCount(3);
  await report.getByText("View daily amounts and row counts",{exact:true}).click();
  const table=report.getByRole("region",{name:"Daily sales table"});
  await expect(table.getByRole("row").nth(2)).toContainText("No usable rows");
  await expect(table.getByRole("row").nth(2)).toContainText("0.00 USD");
  const [download]=await Promise.all([page.waitForEvent("download"),report.getByRole("button",{name:"Download analysis CSV",exact:true}).click()]);
  const csv=await readFile(await download.path(),"utf8");
  expect(csv).toContain("Daily,Day 2,2026-04-02,2026-04-05,,0.00,,0,1,USD,No usable rows in one or both periods for this day");
  expect(csv).toContain("Daily,Day 1,2026-04-01,2026-04-04,100.00,-12.34,-112.34,1,1,USD");
  expect(csv).toContain("Breakdown,Coffee");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
