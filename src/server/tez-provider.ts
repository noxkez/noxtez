import { HttpError } from "./http";

export type Turn = { role:"user"|"assistant"; content:string };
export type Provider = { endpoint:string; apiKey:string; model:string; tokenParameter?:"max_tokens"|"max_completion_tokens"; streamUsage?:boolean };
export type Usage = { input:number;output:number };
type Hooks = { onText:(token:string)=>void; onUsage:(usage:Usage)=>void };
const instruction = "You are Tez, the Noxtez general assistant. Give practical, concise answers. Say when uncertain. Your messages cannot trigger actions. When asked for platform capabilities, direct the user to the Tool guidance mode, which checks the enabled registry. Never claim a utility, security guarantee, price, test, private feature, or provider is installed. Do not fabricate citations or pretend to have accessed files or the live web. Do not use or request private credentials.";
export const maxOutputTokens = 640;

export function readTurns(value:unknown):Turn[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 12) throw new HttpError(400,"Send one to twelve conversation messages.");
  const turns = value.map((item:unknown) => {
    if (!item || typeof item !== "object") throw new HttpError(400,"Invalid conversation message.");
    const { role,content } = item as Partial<Turn>;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string" || !content.trim() || content.length > 2200) throw new HttpError(400,"Each message must contain 1–2,200 characters.");
    return { role,content:content.trim() };
  });
  if (turns.at(-1)?.role !== "user" || turns.reduce((sum,item) => sum+item.content.length,0) > 8500) throw new HttpError(400,"Keep conversation context under 8,500 characters and end with a question.");
  return turns;
}

export async function streamProvider(provider:Provider,turns:Turn[],hooks:Hooks,signal:AbortSignal,transport = fetch) {
  const upstream = await transport(provider.endpoint,{
    method:"POST",headers:{ Authorization:"Bearer " + provider.apiKey,"Content-Type":"application/json","Accept":"text/event-stream, application/json" },
    body:JSON.stringify({ model:provider.model, messages:[{ role:"system",content:instruction },...turns], stream:true,
      [provider.tokenParameter ?? "max_completion_tokens"]:maxOutputTokens,
      ...(provider.streamUsage ? {stream_options:{include_usage:true}} : {}) }),
    signal,redirect:"error",cache:"no-store"
  });
  if (!upstream.ok || !upstream.body) {
    await upstream.body?.cancel();
    throw new Error("Inference provider returned an error.");
  }
  const reader = upstream.body.getReader(), decoder = new TextDecoder();
  let buffer = "", outputBytes = 0, inputBytes = 0, done = false, usable = false;
  const append = (text:string) => {
    if (!text) return;
    outputBytes += text.length;
    if (outputBytes > 16_000) throw new Error("Inference response exceeded the output limit.");
    usable = true;
    hooks.onText(text);
  };
  function consume(raw:string) {
    if (raw === "[DONE]") { done = true; return; }
    const data = JSON.parse(raw) as {
      error?:unknown;
      choices?:{ delta?:{content?:unknown};message?:{content?:unknown};finish_reason?:unknown }[];
      usage?:{prompt_tokens?:number;completion_tokens?:number};
    };
    if (data.error) throw new Error("The inference provider could not complete the request.");
    const choice = data.choices?.[0];
    const content = choice?.delta?.content ?? choice?.message?.content;
    if (typeof content === "string") append(content);
    if (choice?.finish_reason) done = true;
    if (data.usage) hooks.onUsage({ input:Number.isSafeInteger(data.usage.prompt_tokens) && data.usage.prompt_tokens! >= 0 ? data.usage.prompt_tokens! : 0,output:Number.isSafeInteger(data.usage.completion_tokens) && data.usage.completion_tokens! >= 0 ? data.usage.completion_tokens! : 0 });
  }
  try {
    const json = upstream.headers.get("content-type")?.includes("application/json");
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      inputBytes += chunk.value.byteLength;
      if (inputBytes > 500_000) throw new Error("Inference response exceeded the transport limit.");
      buffer += decoder.decode(chunk.value,{stream:true});
      if (!json) {
        let newline:number;
        while ((newline = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0,newline).trimEnd();
          buffer = buffer.slice(newline+1);
          if (line.startsWith("data:")) consume(line.slice(5).trimStart());
        }
      }
    }
    buffer += decoder.decode();
    if (json) { consume(buffer); done = true; }
    else if (buffer.startsWith("data:")) consume(buffer.slice(5).trim());
    if (!usable || !done) throw new Error("The inference response ended before it was complete.");
  } finally { await reader.cancel().catch(()=>{}); reader.releaseLock(); }
}

