import { pathao, sb } from "./pathao.js";
export const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const CID=/^[A-Za-z0-9_-]{1,64}$/;
export function deliveryStatus(value){
 const s=String(value||"").toLowerCase().trim().replace(/^order\./,"").replace(/[_-]+/g," ").replace(/\s+/g," ");
 if(/paid return|return paid/.test(s))return "Paid return";
 if(/partial/.test(s))return "Partial delivery";
 if(/return id created|return in transit|returning|return pending|return requested/.test(s))return "Returning";
 if(/returned|^return$|regular return|return completed/.test(s))return "Returned";
 if(/cancel/.test(s))return "Cancelled";
 if(/exchange/.test(s))return "Exchange";
 if(/^(delivered|completed|successful|successfully delivered)$/.test(s))return "Delivered";
 if(/delivery failed|pickup failed|undelivered/.test(s))return "Delivery failed";
 if(/hold/.test(s))return "On hold";
 if(/assigned for delivery|out for delivery/.test(s))return "Out for delivery";
 if(/transit|pickup|picked|sorting hub|last mile/.test(s))return "In transit";
 return "Order received";
}
export function displayStatus(o){
 if(o.delivery_method==="self_delivery"&&o.order_source==="messenger"&&o.status!=="cancelled") return "Delivered";
 const d=deliveryStatus(o.pathao_status);
 return d!=="Order received"?d:o.status==="cancelled"?"Cancelled":"Order received";
}
export async function readPathao(env,order){
 const cid=String(order.pathao_consignment_id||"");
 if(!UUID.test(order.id)||!CID.test(cid)||order.delivery_method==="self_delivery")return null;
 const r=await pathao(env,"GET","/aladdin/api/v1/orders/"+encodeURIComponent(cid)+"/info");
 const d=r.json?.data,status=String(d?.order_status_slug||d?.order_status||"").trim();
 if(!r.ok||!status||String(d?.consignment_id||"").toLowerCase()!==cid.toLowerCase()||(d.merchant_order_id&&String(d.merchant_order_id).toLowerCase()!==order.id.toLowerCase()))return null;
 return {status,data:d};
}
export async function persistPathao(env,order,status){
 if(!UUID.test(order.id)||!CID.test(String(order.pathao_consignment_id||""))||!status||status.length>120)return false;
 const previous=deliveryStatus(order.pathao_status),next=deliveryStatus(status);
 // Low-information API responses must not regress confirmed terminal statuses.
 if(["Delivered","Paid return","Returned","Cancelled","Partial delivery"].includes(previous)&&["Order received","In transit","Out for delivery","On hold","Delivery failed"].includes(next))return true;
 if(previous==="Paid return"&&next==="Returned")return true;
 if(order.pathao_status===status)return true;
 const filter=order.pathao_status==null?"pathao_status=is.null":"pathao_status=eq."+encodeURIComponent(order.pathao_status);
 const r=await sb(env,"/rest/v1/orders?id=eq."+order.id+"&pathao_consignment_id=eq."+encodeURIComponent(order.pathao_consignment_id)+"&"+filter,{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({pathao_status:status})});
 return r.ok;
}
