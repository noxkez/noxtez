import { databaseConfigured,getDb,type Database } from "@/server/db";
import { apiError,body,HttpError,rateLimit,requireOrigin,response,sourceKey } from "@/server/http";
import { configuredProviders,readCatalog,readTezSettings } from "@/server/settings";
import { readTurns,streamProvider,type Usage } from "@/server/tez-provider";
import { toolReply } from "@/lib/tez-search";

const fallback = "General AI is currently unavailable. Ask about a Noxtez tool, supported file type or browser workflow.";
const encoder = new TextEncoder();
export const maxDuration = 45;

export async function GET() {
  try {
    const settings = await readTezSettings(), provider = configuredProviders().get(settings.provider);
    return response({ enabled:settings.enabled,general:Boolean(databaseConfigured() && settings.general && provider?.models.includes(settings.model)),prompts:settings.prompts });
  } catch (error) { return apiError(error); }
}
export async function POST(request:Request) {
  try {
    requireOrigin(request);
    const data = await body(request,36_000);
    if (data.mode !== "tool" && data.mode !== "general") throw new HttpError(400,"Choose tool guidance or general AI.");
    const turns = readTurns(data.turns);
    const settings = await readTezSettings();
    if (!settings.enabled) throw new HttpError(403,"Tez is currently disabled.");
    const question = turns.at(-1)!.content;
    const previous = turns.slice(0,-1).reverse().find(turn => turn.role === "user")?.content;
    if (data.mode === "tool") {
      const { list } = await readCatalog();
      const result = toolReply(question,list,previous);
      return response(result ?? { source:"unavailable",text:"I can help find and explain tools in the Noxtez catalog. Try naming a task or file type, such as merging PDFs or converting CSV to JSON.",recommendations:[] });
    }
    const provider = configuredProviders().get(settings.provider);
    if (!databaseConfigured() || !settings.general || !provider?.models.includes(settings.model)) {
      const { list } = await readCatalog();
      return response(toolReply(question,list,previous) ?? { source:"unavailable",text:fallback,recommendations:[] });
    }
    const db = await getDb();
    await rateLimit(db,"tez-inference",sourceKey(request),10,60);
    const day = new Date().toISOString().slice(0,10);
    const cap = Math.min(settings.dailyRequests, Number(process.env.TEZ_HARD_DAILY_CAP || "1000"));
    if (!Number.isSafeInteger(cap) || cap < 1) throw new HttpError(503,"General AI is currently unavailable.");
    const permits = await db.query(
      "INSERT INTO noxtez.tez_usage(day,reserved) VALUES($1,1) ON CONFLICT(day) DO UPDATE SET reserved=noxtez.tez_usage.reserved+1 WHERE noxtez.tez_usage.reserved < $2 RETURNING day",[day,cap]);
    if (!permits.length) throw new HttpError(429,"Tez has reached its daily general AI limit. Tool guidance is still available.");

    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal,request.signal,AbortSignal.timeout(28_000)]);
    const stream = new ReadableStream<Uint8Array>({
      async start(output) {
        let usage:Usage = { input:0,output:0 }, outcome:"succeeded"|"failed"|"cancelled" = "succeeded";
        const emit = (data:unknown) => output.enqueue(encoder.encode(JSON.stringify(data)+"\n"));
        try {
          emit({ type:"start",source:"provider" });
          await streamProvider({ ...provider,model:settings.model },turns,{
            onText:text => emit({ type:"delta",text }),
            onUsage:result => { usage = result; }
          },signal);
        } catch {
          outcome = controller.signal.aborted || request.signal.aborted ? "cancelled" : "failed";
          if (outcome === "failed") emit({ type:"error",text:"General AI could not finish. Try again or switch to tool guidance." });
        } finally {
          await track(db,day,outcome,usage,settings.inputPrice,settings.outputPrice);
          try { output.close(); } catch { /* Client already cancelled. */ }
        }
      },
      cancel() { controller.abort(); }
    });
    return new Response(stream,{ headers:{ "Content-Type":"application/x-ndjson; charset=utf-8","Cache-Control":"no-store, no-transform","X-Accel-Buffering":"no" } });
  } catch (error) { return apiError(error); }
}
async function track(db:Database,day:string,outcome:"succeeded"|"failed"|"cancelled",usage:Usage,inputPrice:number,outputPrice:number) {
  try {
    const cost = Math.round(usage.input*inputPrice + usage.output*outputPrice);
    await db.query("UPDATE noxtez.tez_usage SET " + outcome + "=" + outcome + "+1,input_tokens=input_tokens+$2,output_tokens=output_tokens+$3,estimated_microusd=estimated_microusd+$4 WHERE day=$1",
      [day,usage.input,usage.output,cost]);
  } catch (error) { console.error("tez_usage_update_failed",error instanceof Error ? error.name : "unknown"); }
}

