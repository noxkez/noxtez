const knownNames=new Set(["Error","PostgresError","ConnectionError","TimeoutError","AbortError","TypeError","AggregateError"]);
const knownCodes=new Set(["DB_PROBE_TIMEOUT","TLS_CLOSED","TLS_HANDSHAKE_FAILED","ECONNREFUSED","ECONNRESET","EHOSTUNREACH","ENETUNREACH","ENOTFOUND","EAI_AGAIN","ETIMEDOUT","CONNECT_TIMEOUT","CONNECTION_CLOSED","CONNECTION_DESTROYED"]);
export function logDatabaseIssue(scope:string,error:unknown){
  const candidate=error && typeof error==="object"?error as {name?:unknown;code?:unknown}:{};
  const name=typeof candidate.name==="string"&&knownNames.has(candidate.name)?candidate.name:"unknown";
  const code=typeof candidate.code==="string"&&(/^[0-9A-Z]{5}$/.test(candidate.code)||knownCodes.has(candidate.code))?candidate.code:"unknown";
  console.error(scope,{name,code});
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
