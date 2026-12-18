import test from "node:test";
import assert from "node:assert/strict";
import {parseCsv} from "../src/engine/csv";
import {compareSales,csvSalesTable,dateLabel,parseSalesAmount,parseSalesDate,salesEntries,salesReportCsv,suggestSalesMapping} from "../src/engine/sales-analysis";

test("Shopify report compares equal periods and finds the largest measurable category decline",()=>{
  const table=csvSalesTable("Day,Product title,Net sales,Currency\n2026-04-01,Tea,120.00,USD\n2026-04-02,Coffee,80.00,USD\n2026-04-03,Tea,25.00,USD\n2026-04-04,Coffee,85.00,USD");
  const map=suggestSalesMapping(table);
  const result=compareSales(salesEntries(table,map),2);
  assert.equal(result.comparable,true);
  assert.equal(result.previous.amount,20000);
  assert.equal(result.current.amount,11000);
  assert.equal(result.change,-9000);
  assert.equal(result.percentage,-45);
  assert.equal(result.largestDrop?.label,"Tea");
  assert.equal(result.largestDrop?.change,-9500);
  assert.equal(result.currency,"USD");
  assert.equal(dateLabel(result.priorEnd),"2026-04-02");
  assert.equal(dateLabel(result.currentStart),"2026-04-03");
});

test("Shopify raw orders avoid repeated line-item totals and reject conflicting totals",()=>{
  const head="Name,Created at,Lineitem name,Total,Currency,Source";
  const data=[head,"#123,2026-04-01 12:00:00 +0530,Coffee,220.00,USD,web","#123,2026-04-01 12:00:00 +0530,Sugar,220.00,USD,web","#124,2026-04-02 19:55:00 +0530,Tea,110.00,USD,web"];
  const table=csvSalesTable(data.join("\n"));
  const map=suggestSalesMapping(table);
  const rows=salesEntries(table,map);
  assert.equal(rows.repeated,1);
  assert.equal(rows.data.length,2);
  assert.equal(compareSales(rows,1).change,-11000);
  data[2]=data[2].replace("220.00","221.00");
  assert.throws(()=>salesEntries(csvSalesTable(data.join("\n")),map),/conflicting/);
});

test("Tally voucher exports filter non-sales and allow explicit local accounting amount mapping",()=>{
  const csv="Date;Particulars;Vch Type;Vch No.;Debit;Credit\n1-Apr-26;North;Sales;001;;1,25,000.00\n1-Apr-26;North;Receipt;002;;50,000.00\n2-Apr-26;South;Sales;003;;98,000.50";
  const table=csvSalesTable(csv,";");
  const map=suggestSalesMapping(table);
  assert.equal(map.dateFormat,"tally");
  assert.equal(map.filterValue,"Sales");
  assert.equal(map.amount,-1);
  const rows=salesEntries(table,{...map,amount:5});
  assert.equal(rows.filtered,1);
  assert.equal(compareSales(rows,1).change,-2699950);
});

test("mixed currencies and ambiguous date/amount choices cannot yield a misleading comparison",()=>{
  const table=csvSalesTable("Date,Amount,Currency\n2026-04-01,4,USD\n2026-04-02,2,INR");
  assert.throws(()=>compareSales(salesEntries(table,suggestSalesMapping(table)),1),/more than one currency/);
  assert.equal(parseSalesDate("10/02/2026","iso"),undefined);
  assert.equal(dateLabel(parseSalesDate("10/02/2026","day-first")!),"2026-02-10");
  assert.equal(dateLabel(parseSalesDate("10/02/2026","month-first")!),"2026-10-02");
  assert.equal(dateLabel(parseSalesDate("45292","excel")!),"2024-01-01");
  assert.equal(parseSalesDate("2026-02-30","iso"),undefined);
  assert.equal(parseSalesAmount("(1.234,19)","comma"),-123419);
  assert.equal(parseSalesAmount("1,23.45","dot"),undefined);
  assert.equal(parseSalesAmount("12.345","dot"),undefined);
});

test("incomplete coverage or a zero baseline never produces a confident change percentage",()=>{
  const table=csvSalesTable("Date,Amount\n2026-01-01,0.00\n2026-01-03,12.00");
  const rows=salesEntries(table,suggestSalesMapping(table));
  const gap=compareSales(rows,2);
  assert.equal(gap.comparable,false);
  assert.equal(gap.percentage,undefined);
});

test("pairs daily amounts exactly and differentiates zero from missing observations",()=>{
  const table=csvSalesTable("Day,Product,Net sales\n2026-04-01,Tea,100.00\n2026-04-03,Tea,130.00\n2026-04-04,Tea,-12.34\n2026-04-05,Tea,0.00\n2026-04-06,=Forecast,102.15");
  const source=salesEntries(table,suggestSalesMapping(table));
  const report=compareSales(source,3);
  assert.deepEqual(report.daily.map(({previous,current})=>[previous.amount,previous.count,current.amount,current.count]),
    [[10000,1,-1234,1],[0,0,0,1],[13000,1,10215,1]]);
  assert.equal(report.daily.reduce((sum,pair)=>sum+pair.previous.amount,0),report.previous.amount);
  assert.equal(report.daily.reduce((sum,pair)=>sum+pair.current.amount,0),report.current.amount);
  const csv=parseCsv(salesReportCsv(report,source,{metric:"Net sales",dateColumn:"Day",breakdown:"Product",findings:"Recorded data only"}));
  assert.deepEqual(csv.data.find(row=>row[0]==="Daily"&&row[1]==="Day 2")?.slice(2,9),["2026-04-02","2026-04-05","","0.00","","0","1"]);
  assert.equal(csv.data.find(row=>row[0]==="Daily"&&row[1]==="Day 1")?.[5],"-12.34");
  assert.ok(csv.data.some(row=>row[0]==="Breakdown"&&row[1]==="'=Forecast"));
});

test("insufficient coverage is flagged in the CSV without presenting a period change",()=>{
  const table=csvSalesTable("Date,Amount\n2026-05-02,4.00\n2026-05-04,3.00");
  const source=salesEntries(table,suggestSalesMapping(table)), report=compareSales(source,2);
  const [summary]=parseCsv(salesReportCsv(report,source,{metric:"Amount",dateColumn:"Date",findings:"Incomplete coverage"})).data;
  assert.equal(summary[6],"");
  assert.match(summary[10],/Coverage insufficient/);
});
