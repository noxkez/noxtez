import { createServer } from "node:http";
const port=Number(process.argv[2]);
export const ownerId="f947929f-72ae-4bcf-b2bf-98b1d6acc888";
const otherId="e68c5c5d-5c1f-458a-91d1-087930c43399";
const factor="aaa22ebb-54de-43a3-941a-b18dc3f4470f",challenge="decaaa65-028b-42ca-b33b-abd6c2d24588";
const token=(sub,aal)=>"e30."+Buffer.from(JSON.stringify({sub,aal,exp:Math.floor(Date.now()/1000)+1800})).toString("base64url")+".fixture";
const response=(res,body,status=200)=>{res.writeHead(status,{"Content-Type":"application/json"});res.end(JSON.stringify(body));};
createServer(async(req,res)=>{
  const url=new URL(req.url,"http://127.0.0.1");
  if(url.pathname==="/health")return response(res,{ok:true});
  if(req.headers.apikey!=="sb_publishable_noxtez_test")return response(res,{},401);
  let raw="";for await(const part of req)raw+=part;
  const body=raw?JSON.parse(raw):{};
  if(url.pathname==="/auth/v1/token"&&url.searchParams.get("grant_type")==="password"){
    if(body.password!=="synthetic-password-owner-test"||!["owner@example.test","other@example.test"].includes(body.email))return response(res,{},401);
    return response(res,{access_token:token(body.email==="owner@example.test"?ownerId:otherId,"aal1")});
  }
  try{
    const claims=JSON.parse(Buffer.from(req.headers.authorization.split(".")[1],"base64url").toString());
    if(claims.sub!==ownerId)return response(res,{},401);
    if(url.pathname==="/auth/v1/user")return response(res,{id:ownerId,factors:[{id:factor,factor_type:"totp",status:"verified"}]});
    if(url.pathname===`/auth/v1/factors/${factor}/challenge`)return response(res,{id:challenge});
    if(url.pathname===`/auth/v1/factors/${factor}/verify`&&body.code==="123456"&&body.challenge_id===challenge)return response(res,{access_token:token(ownerId,"aal2")});
  }catch{}
  return response(res,{},401);
}).listen(port,"127.0.0.1");
