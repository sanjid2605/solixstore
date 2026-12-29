import { pathao, json, sb } from "../_lib/pathao.js";
import { persistPathao } from "../_lib/pathao-sync.js";

const FRONTEND = "https://solix-reconcile-ledger.richhorse8192.chatgpt.site";
const HOSTS = new Set(["solixbd.me","www.solixbd.me","solixstore.pages.dev"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CONSIGNMENT = /^[A-Za-z0-9_-]{1,64}$/;
const LIMIT = 8;
const headers = {"Access-Control-Allow-Origin":FRONTEND,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Authorization, Content-Type","Cache-Control":"no-store","Vary":"Origin"};
const reply = (body,status=200)=>json(body,status,headers);

async function isAdmin(request, env) {
  const authorization = request.headers.get("Authorization") || "";
  if (!/^Bearer\s+\S+$/i.test(authorization)) return false;
  try {
    const r=await fetch(env.SUPABASE_URL.replace(/\/$/,"")+"/rest/v1/rpc/is_store_admin",{
      method:"POST",headers:{apikey:String(env.SUPABASE_SERVICE_KEY),Authorization:authorization,"Content-Type":"application/json"},body:"{}"
    });
    return r.ok && await r.json() === true;
  } catch { return false; }
}

export function onRequestOptions({request}) {
  if (!HOSTS.has(new URL(request.url).hostname) || request.headers.get("Origin") !== FRONTEND) return reply({error:"Origin not permitted"},403);
  return new Response(null,{status:204,headers});
}

export async function onRequestPost({request,env}) {
  if (!HOSTS.has(new URL(request.url).hostname) || request.headers.get("Origin") !== FRONTEND) return reply({error:"Origin not permitted"},403);
  if (!await isAdmin(request,env)) return reply({error:"SOLIX admin authorization required. Sign in again."},403);
  let body;
  try { body=await request.json(); } catch { return reply({error:"Invalid request"},400); }
  const raw=body?.orderIds;
  if(!Array.isArray(raw)||!raw.length||raw.length>LIMIT||raw.some(x=>typeof x!=="string"||!UUID.test(x)))return reply({error:"Provide 1–8 valid SOLIX order IDs"},400);
  const ids=[...new Set(raw.map(x=>x.toLowerCase()))];
  // Never accept an arbitrary consignment supplied by a browser: read IDs from the existing SOLIX database.
  let list;
  try { list=await sb(env,`/rest/v1/orders?id=in.(${ids.join(",")})&select=id,pathao_consignment_id,delivery_method,pathao_status`); }
  catch {return reply({error:"Could not read website order references"},502);}
  if(!list.ok||!Array.isArray(list.data))return reply({error:"Could not read website order references"},502);
  const byId=new Map(list.data.map(x=>[String(x.id).toLowerCase(),x]));
  const records=[],failures=[];
  for (let i=0;i<ids.length;i++) {
    const orderId=ids[i],order=byId.get(orderId),cid=String(order?.pathao_consignment_id||"");
    if(!order||order.delivery_method==="self_delivery"||!CONSIGNMENT.test(cid)){failures.push({orderId,reason:"No linked Pathao consignment"});continue;}
    try {
      const r=await pathao(env,"GET",`/aladdin/api/v1/orders/${encodeURIComponent(cid)}/info`);
      if(!r.ok){failures.push({orderId,reason:r.status===429?"Pathao rate limit; retry later":r.status===404?"Pathao order not found or no longer available":`Pathao responded HTTP ${r.status}`});if(r.status===429){for(const remaining of ids.slice(i+1)) failures.push({orderId:remaining,reason:"Skipped after Pathao rate limit"});break;}}
      else{
        const d=r.json?.data;
        const status=String(d?.order_status_slug||d?.order_status||"").trim();
        if(!d||!status||String(d.consignment_id||"").toLowerCase()!==cid.toLowerCase()||(d.merchant_order_id&&String(d.merchant_order_id).toLowerCase()!==orderId)){
          failures.push({orderId,reason:"Pathao response did not match the linked SOLIX order"});
        }else {
          // Some merchant responses include financial fields; never infer them from an invoice ID or quoted collectible amount.
          const financial={};
          const names={collected:"collected_amount",delivery:"delivery_fee",cod:"cod_fee",returnFee:"return_fee",exchangeFee:"exchange_fee",other:"other_fee",expected:"net_settlement"};
          for(const [key,field] of Object.entries(names)){
            const value=d[field];
            if((typeof value==="number"||typeof value==="string"&&/^-?\d+(?:\.\d+)?$/.test(value.trim()))&&Number.isFinite(Number(value)))financial[key]=Number(value);
          }
          if(!await persistPathao(env,order,status.slice(0,120)))failures.push({orderId,reason:"Verified status could not be saved to website"});
          records.push({consignment_id:cid,merchant_order_id:orderId,status:status.slice(0,120),updated_at:String(d.updated_at||"").slice(0,40),invoice_id:d.invoice_id==null?null:String(d.invoice_id).slice(0,80),checked_at:new Date().toISOString(),financial});
        }
      }
    }catch{failures.push({orderId,reason:"Pathao request failed; retry later"});}
    // Spread reads out to avoid hammering the existing merchant integration.
    if(i<ids.length-1)await new Promise(resolve=>setTimeout(resolve,1500));
  }
  return reply({records,failures,requested:ids.length});
}
