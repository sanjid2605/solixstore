import { sb,json } from "../_lib/pathao.js";
import { UUID,CID,readPathao,persistPathao,deliveryStatus } from "../_lib/pathao-sync.js";
async function safeEqual(a,b){
 const enc=new TextEncoder(),[x,y]=await Promise.all([crypto.subtle.digest("SHA-256",enc.encode(a)),crypto.subtle.digest("SHA-256",enc.encode(b))]);
 return crypto.subtle.timingSafeEqual?crypto.subtle.timingSafeEqual(x,y):new Uint8Array(x).reduce((v,n,i)=>v|(n^new Uint8Array(y)[i]),0)===0;
}
export async function onRequestPost({request,env}){
 if(!env.PATHAO_WEBHOOK_SECRET||!env.PATHAO_WEBHOOK_INTEGRATION_SECRET)return json({error:"Webhook not configured"},503);
 let body;try{body=await request.json()}catch{return json({error:"Invalid body"},400)}
 const event=String(body?.event||"");
 if(event==="webhook_integration")return json({accepted:true},202,{"X-Pathao-Merchant-Webhook-Integration-Secret":env.PATHAO_WEBHOOK_INTEGRATION_SECRET});
 const signature=request.headers.get("X-PATHAO-Signature")||"";
 if(!signature||!await safeEqual(signature,env.PATHAO_WEBHOOK_SECRET))return json({error:"Unauthorized"},401);
 const cid=String(body.consignment_id||""),id=String(body.merchant_order_id||"");
 if(!event.startsWith("order.")||!CID.test(cid))return json({accepted:true,ignored:true},202);
 const filter=UUID.test(id)?"&id=eq."+id:"";
 try{
  const list=await sb(env,"/rest/v1/orders?pathao_consignment_id=eq."+encodeURIComponent(cid)+filter+"&select=id,pathao_consignment_id,pathao_status,delivery_method&limit=2");
  if(!list.ok)return json({error:"Database unavailable"},503);
  if(!Array.isArray(list.data)||list.data.length!==1)return json({accepted:true,ignored:true},202);
  const order=list.data[0],verified=await readPathao(env,order);
  if(!verified)return json({error:"Courier verification pending"},503);
  let status=verified.status;
  if(deliveryStatus(event)==="Paid return"&&deliveryStatus(status)==="Returned")status="paid_return";
  if(!await persistPathao(env,order,status))return json({error:"Status save failed"},503);
  return json({accepted:true},202);
 }catch{return json({error:"Retry later"},503)}
}
