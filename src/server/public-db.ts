const knownNames=new Set(["Error","PostgresError","ConnectionError","TimeoutError","AbortError","TypeError","AggregateError"]);
const knownCodes=new Set([
  "DB_PROBE_TIMEOUT","TLS_CLOSED","TLS_HANDSHAKE_FAILED","ERR_TLS_CERT_ALTNAME_INVALID","CERT_HAS_EXPIRED","SELF_SIGNED_CERT_IN_CHAIN",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE","UNABLE_TO_GET_ISSUER_CERT_LOCALLY","DEPTH_ZERO_SELF_SIGNED_CERT",
  "ECONNREFUSED","ECONNRESET","EHOSTUNREACH","ENETUNREACH","ENOTFOUND","EAI_AGAIN","ETIMEDOUT","CONNECT_TIMEOUT",
  "CONNECTION_CLOSED","CONNECTION_DESTROYED","CONNECTION_ENDED","ERR_INVALID_URL",
  "28000","28P01","3D000","3F000","42P01","42704","42501","53300","57P01","57P03","08000","08001","08003","08004","08006",
]);

// Only emit fixed identifiers. A driver/runtime message may contain the URL,
// username, server content, or query data; never log it or any captured text.
const classifications:Array<readonly [RegExp,string]>=[
  [/cannot perform i\/o on behalf of a different request|i\/o objects? (?:created|belonging) (?:in|to) a different request/i,"WORKER_CROSS_REQUEST_IO"],
  [/reading files not supported on cloudflare|(?:fs|filesystem)(?: access)? (?:is )?not (?:enabled|supported)/i,"WORKER_FILE_UNSUPPORTED"],
  [/unsupported (?:tls|ssl) (?:option|configuration)|(?:rejectunauthorized|sslrootcert|checkserveridentity)(?: option)? (?:is )?not (?:supported|implemented|available)|node:tls (?:is )?not (?:available|supported|implemented)|tls\.connect (?:is )?not a function/i,"WORKER_TLS_UNSUPPORTED"],
  [/(?:node:net|net\.connect) (?:is )?not (?:available|supported|implemented|a function)|(?:the )?\x27?net\x27? module is not (?:available|supported|implemented)/i,"WORKER_SOCKET_UNSUPPORTED"],
  [/connections? (?:to (?:cloudflare|this (?:ip|address)) )?(?:prohibited|blocked|not allowed)|cannot connect to (?:a cloudflare ip|the worker itself)|connection loop detected/i,"WORKER_SOCKET_BLOCKED"],
  [/proxy request failed, cannot connect to the specified address/i,"WORKER_SOCKET_PROXY"],
  [/self[- ]signed certificate|certificate (?:has expired|verify failed|is not trusted)|unable to (?:verify the first certificate|get local issuer certificate)|hostname.*does not match.*certificate|untrusted (?:root|certificate authority)/i,"TLS_CERTIFICATE"],
  [/tls handshake failed|ssl handshake failure|server does not support ssl|tls connection (?:was )?closed|tls connection was closed during handshake/i,"TLS_HANDSHAKE_FAILED"],
  [/getaddrinfo (?:enotfound|eai_again)|dns (?:lookup|resolution) (?:failed|error)|name or service not known/i,"NETWORK_DNS"],
  [/password authentication failed|sasl authentication failed|no pg_hba\.conf entry/i,"DB_AUTH_REJECTED"],
  [/tenant or user not found|database (?:user|role) not found/i,"DB_POOLER_IDENTITY"],
  [/permission denied for (?:schema|relation|table)|insufficient privilege/i,"DB_PERMISSION"],
  [/relation\b.{0,120}\bdoes not exist|schema\b.{0,120}\bdoes not exist/i,"DB_SCHEMA_MISSING"],
  [/(?:failed to parse|invalid|malformed) (?:connection (?:string|uri)|url)|invalid port number/i,"DB_URI_INVALID"],
  [/connection (?:was )?refused|socket hang up|connection (?:was )?reset/i,"DB_SOCKET_FAILURE"],
  [/connect timeout|connection timed out|connection timeout/i,"CONNECT_TIMEOUT"],
];
function safeField(input:object,key:string):unknown{
  try{return (input as Record<string,unknown>)[key];}catch{return undefined;}
}
export function databaseIssue(error:unknown){
  let outerName="unknown";
  let guessed:{name:string;code:string}|undefined;
  const pending=[error],seen=new Set<object>();
  for(let steps=0;pending.length&&steps<8;steps++){
    const next=pending.shift();
    if(!next||typeof next!=="object"||seen.has(next))continue;
    seen.add(next);
    const rawName=safeField(next,"name"), rawCode=safeField(next,"code"), rawMessage=safeField(next,"message");
    const name=typeof rawName==="string"&&knownNames.has(rawName)?rawName:"unknown";
    if(outerName==="unknown"&&name!=="unknown")outerName=name;
    if(typeof rawCode==="string"&&knownCodes.has(rawCode))return {name:name==="unknown"?outerName:name,code:rawCode};
    if(!guessed&&typeof rawMessage==="string"){
      const pattern=classifications.find(([regex])=>regex.test(rawMessage.slice(0,2048)));
      if(pattern)guessed={name:name==="unknown"?outerName:name,code:pattern[1]};
    }
    pending.push(safeField(next,"cause"));
    const errors=safeField(next,"errors");
    if(Array.isArray(errors))pending.push(...errors.slice(0,4));
  }
  return guessed??{name:outerName,code:"unknown"};
}
export function logDatabaseIssue(scope:string,error:unknown,stage?:"adapter"|"query"){
  console.error(scope,stage?{...databaseIssue(error),stage}:databaseIssue(error));
}

export async function databaseDeadline<T>(operation:()=>Promise<T>,ms:number):Promise<T>{
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{
    const deadline=new Promise<never>((_,reject)=>{timer=setTimeout(()=>{
      reject(Object.assign(new Error("Database deadline"),{name:"TimeoutError",code:"DB_PROBE_TIMEOUT"}));
    },ms);});
    return await Promise.race([operation(),deadline]);
  }finally{clearTimeout(timer);}
}

// Do not share unresolved database operations between requests: Worker I/O is
// request-scoped. After a failure, only the next due request performs a probe.
export function publicDatabaseRead<T>(scope:string,operation:()=>Promise<T>,fallback:()=>T, timeoutMs=2_500, cooldownMs=8_000){
  let retryAt=0;
  return async ():Promise<T>=>{
    const now=Date.now();
    if(now<retryAt)return fallback();
    if(retryAt)retryAt=now+cooldownMs;
    try{
      const value=await databaseDeadline(operation,timeoutMs);
      retryAt=0;
      return value;
    }catch(error){
      retryAt=Date.now()+cooldownMs;
      logDatabaseIssue(scope,error);
      return fallback();
    }
  };
}
