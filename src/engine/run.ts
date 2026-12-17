import { daily } from "@/lib/directory/daily";
import { calculators } from "@/lib/directory/calculators";
import { operations } from "@/lib/operations";
import { getTool } from "@/lib/catalog";
import { validateFiles } from "@/lib/files";
import { numeric,outputFile, type ToolRequest, type ToolOutput } from "./types";

export async function runTool(request: ToolRequest): Promise<ToolOutput> {
  if (request.workflow === "csv-cleanup") {
    const first = await runTool({ ...request,workflow:undefined,id:"csv-dedupe" });
    return runTool({ ...request,workflow:undefined,id:"csv-to-json",text:first.text ?? "" });
  }
  const tool = getTool(request.id);
  if (!tool) throw new Error("This tool is unavailable.");
  if (tool.input === "file") await validateFiles(tool,request.files);
  if (tool.input === "text") {
    if (!request.text.trim() && tool.id !== "word-count") throw new Error("Enter text before running this tool.");
    if (new TextEncoder().encode(request.text).length > tool.maxBytes) throw new Error("Text input is limited to 1 MB.");
  }
  const values = Object.fromEntries((tool.fields ?? []).map(field => {
    const value = request.values[field.key] ?? field.default;
    if (value.length > 3000 || (field.choices && !field.choices.includes(value))) throw new Error("Choose a valid value for " + field.label + ".");
    return [field.key,value];
  }));
  request = { ...request, values };
  if(daily.some(item=>item.id===tool.id))return (await import("./daily")).runDaily(request);
  const calc=calculators.find(item=>item.id===tool.id);
  if(calc){
    const inputs=calc.fields.map(f=>numeric(values[f.key],f.label,0,1e12,/^(People|Sides|Sessions|Steps|Classes held|Attended|Customers|Compounds per year)/i.test(f.label)));
    const [a,b,c]=inputs;
    if((calc.id==="polygon" && a<3)||(calc.id==="attendance" && (c>=100||a>b))||(calc.id==="triangle" && (a+b<=c||a+c<=b||b+c<=a))||(calc.id==="study"&&a<1)||(calc.id==="churn"&&b>a)||(calc.id==="battery"&&c>100)||(calc.id==="grade"&&Math.max(a,b,c)>100)||(calc.id==="compound"&&inputs[3]===0))throw Error("Check the quantities and ranges in the fields.");
    const result=calc.compute(...inputs);
    if(!Number.isFinite(result)||(calc.id==="runway"&&result<0))throw Error("Check the rates and quantities. A divisor must be greater than zero.");
    return {text:String(+result.toPrecision(12))+" "+calc.unit};
  }
  const op = operations.get(tool.id);
  if (op) return (await import("./operations")).runOperation(tool,request,op);
  if (tool.category === "pdf") return (await import("./pdf")).runPdf(request);
  if (tool.category === "image") return (await import("./raster")).runImage(request);
  if (tool.id === "qr-code") {
    if (new TextEncoder().encode(request.text).length > 1000) throw new Error("Enter at most 1,000 UTF-8 bytes.");
    const qr = await import("qrcode");
    const matrix = qr.create(request.text,{ errorCorrectionLevel:"M" }).modules;
    const border = 4;
    const scale = Math.max(4, Math.floor(384 / (matrix.size + border * 2)));
    const size = (matrix.size + border * 2) * scale;
    const canvas = new OffscreenCanvas(size,size);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("QR generation requires canvas support.");
    context.fillStyle = "#fff"; context.fillRect(0,0,size,size); context.fillStyle = "#000";
    for (let row = 0; row < matrix.size; row++) for (let column = 0; column < matrix.size; column++) {
      if (matrix.get(row,column)) context.fillRect((column+border)*scale,(row+border)*scale,scale,scale);
    }
    return outputFile("qr-code.png",await canvas.convertToBlob());
  }
  return (await import("./text")).runText(request);
}

