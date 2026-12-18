import { HttpError } from "./http";

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function ownerAuthConfig(env:Readonly<Record<string,string|undefined>>=process.env){
  const uid=env.OWNER_SUPABASE_USER_ID?.toLowerCase();
  const key=env.SUPABASE_PUBLISHABLE_KEY ?? "";
  if(!uid||!uuid.test(uid)||!(key.startsWith("sb_publishable_")||isLegacyAnon(key)))return null;
  try{
    const origin=new URL(env.SUPABASE_URL??"");
    const loopback=env.NOXTEZ_LOCAL_DB==="1"&&/^http:\/\/127\.0\.0\.1:\d+$/.test(env.SITE_URL??"")&&origin.protocol==="http:"&&origin.hostname==="127.0.0.1"&&Boolean(origin.port);
    if(!loopback&&!(origin.protocol==="https:"&&/^[a-z0-9]+\.supabase\.co$/.test(origin.hostname)&&!origin.port))return null;
    if(origin.username||origin.password||origin.pathname!=="/"||origin.search||origin.hash)return null;
    const passwordOnly=env.OWNER_PASSWORD_ONLY==="1";
    return {uid,key,origin:origin.origin,passwordOnly,enrollment:!passwordOnly&&env.OWNER_MFA_ENROLLMENT==="1"};
  }catch{return null;}
}
type Config=NonNullable<ReturnType<typeof ownerAuthConfig>>;
type Factor={id?:string;factor_type?:string;status?:string};
type User={id?:string;factors?:Factor[]};
type AuthResult={access_token?:string;id?:string;totp?:{secret?:string}};
type Creds={email:string;password:string};
function claims(token:string):{sub?:string;aal?:string;exp?:number}{
  try{return JSON.parse(Buffer.from(token.split(".")[1],"base64url").toString("utf8"))??{};}
  catch{return {};}
}
function denied():never{throw new HttpError(401,"Email, password or authenticator code is invalid.");}
function isLegacyAnon(key:string){
  if(!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(key))return false;
  try{return JSON.parse(Buffer.from(key.split(".")[1],"base64url").toString("utf8")).role==="anon";}
  catch{return false;}
}

type UpstreamOperation="password_token"|"user"|"totp_enroll"|"totp_challenge"|"totp_verify";
type UpstreamFailure="request_setup"|"request_timeout"|"transport"|"upstream_5xx"|"invalid_json"|"redirect";
const unavailable="Owner authentication is temporarily unavailable.";

export function ownerAuth(config:Config, request:typeof fetch=fetch){
  async function call<T>(operation:UpstreamOperation,path:string,access?:string,body?:Record<string,unknown>):Promise<T>{
    const start=performance.now();
    function fail(cause:UpstreamFailure,status?:number):never{
      console.warn("owner_auth_upstream_failed",{operation,cause,duration_ms:Math.max(0,Math.round(performance.now()-start)),...(status===undefined?{}:{status})});
      throw new HttpError(503,unavailable);
    }
    let signal:AbortSignal;
    try{signal=AbortSignal.timeout(8_000);}catch{return fail("request_setup");}
    let result:Response;
    try{
      result=await request(config.origin+"/auth/v1/"+path,{
        method:body?"POST":"GET",headers:{apikey:config.key,"Content-Type":"application/json",...(access?{Authorization:"Bearer "+access}:{})},
        body:body?JSON.stringify(body):undefined,cache:"no-store",redirect:"manual",signal,
      });
    }catch{return fail(signal.aborted?"request_timeout":"transport");}
    // Workers with older compatibility dates reject redirect:"error"; manual never follows.
    if(result.status>=300&&result.status<400)return fail("redirect",result.status);
    if(result.status===429)throw new HttpError(429,"Too many attempts. Try again shortly.");
    if(result.status>=500)return fail("upstream_5xx",result.status);
    if(!result.ok)denied();
    try{return await result.json() as T;}catch{return fail(signal.aborted?"request_timeout":"invalid_json",result.status);}
  }
  async function checkUser(access:unknown,aal:"aal1"|"aal2"){
    if(typeof access!=="string"||access.length>20_000)denied();
    const c=claims(access);
    if(c.sub!==config.uid||c.aal!==aal||typeof c.exp!=="number"||!Number.isFinite(c.exp)||c.exp<=Date.now()/1000)denied();
    // The token is obtained server-to-server, never supplied by the browser.
    // Supabase's /user independently verifies it and establishes current identity and factors.
    const user=await call<User>("user","user",access);
    if(user?.id!==config.uid)denied();
    return {access,factors:Array.isArray(user.factors)?user.factors.filter(f=>f?.factor_type==="totp"&&typeof f.id==="string"&&uuid.test(f.id)):[]};
  }
  async function begin(creds:Creds){
    const auth=await call<AuthResult>("password_token","token?grant_type=password",undefined,{email:creds.email,password:creds.password});
    return checkUser(auth?.access_token,"aal1");
  }
  return {
    async enroll(creds:Creds){
      if(!config.enrollment)throw new HttpError(404,"Page not found.");
      const {access,factors}=await begin(creds);
      if(factors.some(f=>f.status==="verified"))throw new HttpError(409,"An authenticator is already enrolled. Sign in using its code.");
      // Keep unfinished setup retryable without repeatedly creating factors.
      if(factors.some(f=>f.status==="unverified"))throw new HttpError(409,"An unfinished authenticator setup already exists. Finish it or remove the unverified factor in Supabase before retrying.");
      const newFactor=await call<AuthResult>("totp_enroll","factors",access,{factor_type:"totp",friendly_name:"Noxtez Owner",issuer:"Noxtez"});
      if(typeof newFactor?.id!=="string"||!uuid.test(newFactor.id)||typeof newFactor.totp?.secret!=="string"||!/^[A-Z2-7]{16,104}$/.test(newFactor.totp.secret))
        throw new HttpError(503,"Supabase did not return an authenticator setup key.");
      return {factorId:newFactor.id,secret:newFactor.totp.secret};
    },
    async verify(creds:Creds,code?:string,enrollmentId?:string){
      if(config.passwordOnly){await begin(creds);return;}
      if(!code||!/^\d{6}$/.test(code))denied();
      const {access,factors}=await begin(creds);
      const verified=factors.filter(f=>f.status==="verified");
      const pending=factors.filter(f=>f.status==="unverified");
      const factor=verified.length
        ? (enrollmentId?verified.find(f=>f.id===enrollmentId):verified[0])
        : config.enrollment
          ? (enrollmentId?pending.find(f=>f.id===enrollmentId):pending.length===1?pending[0]:undefined)
          : undefined;
      if(!factor?.id)throw new HttpError(403,"No verified authenticator is enrolled for this owner.");
      const challenge=await call<AuthResult>("totp_challenge","factors/"+factor.id+"/challenge",access,{});
      if(typeof challenge?.id!=="string"||!uuid.test(challenge.id))denied();
      const result=await call<AuthResult>("totp_verify","factors/"+factor.id+"/verify",access,{challenge_id:challenge.id,code});
      const elevated=await checkUser(result?.access_token,"aal2");
      if(!elevated.factors.some(f=>f.id===factor.id&&f.status==="verified"))denied();
    },
  };
}
