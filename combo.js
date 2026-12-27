export const COMBO_KEY="automatic_combo_v1";
function parse(rows){
  return rows.flatMap(({key,value})=>{
    if(key!==COMBO_KEY)return [];
    try{
      const r=JSON.parse(value);
      if(!r||!Array.isArray(r.ids)||!Number.isInteger(r.pairDiscount)||r.pairDiscount<1||
        !Number.isInteger(r.minPairs)||r.minPairs<1||r.minPairs>200)return [];
      return [{...r,key,slug:COMBO_KEY,name:"Combo Offer",off:r.pairDiscount/2,ids:[...new Set(r.ids)]}];
    }catch{return [];}
  });
}
export async function readCombo(db){
  const {data,error}=await db.from("settings").select("key,value").eq("key",COMBO_KEY);
  if(error)throw error;
  return parse(data||[]);
}
export function live(r){return r?.active===true;}
export function eligible(rule,item){
  return live(rule)&&rule.ids.includes(item.id)&&Number(item.price)>rule.off;
}
export function offerLabel(r){
  return r.minPairs===1?"Buy 2 & Save ৳"+r.pairDiscount:
    "Buy "+(2*r.minPairs)+" & Save ৳"+(r.pairDiscount*r.minPairs);
}
export function productOffer(rules,p){
  return (rules||[]).find(r=>eligible(r,p));
}
export function cartPricing(rules,items){
  const rows=items.map(i=>({remaining:Number(i.qty),groups:[]}));
  const r=(rules||[]).find(live);
  const result={discount:0,rows,groups:[],progress:null};
  if(!r)return result;
  const indices=items.map((i,k)=>k).filter(k=>eligible(r,items[k]));
  const count=indices.reduce((n,k)=>n+Number(items[k].qty),0);
  const pairs=Math.floor(count/2);
  const next=pairs<r.minPairs?2*r.minPairs-count:2-count%2;
  result.progress=count?{count,pairs,next,rule:r}:null;
  if(pairs<r.minPairs)return result;
  const group={number:1,name:"Combo Offer",pairs,off:r.off};
  result.groups=[group];
  let remaining=pairs*2;
  for(const k of indices){
    const qty=Math.min(remaining,rows[k].remaining);
    if(qty){rows[k].remaining-=qty;rows[k].groups.push({group,qty});remaining-=qty;}
  }
  result.discount=pairs*r.pairDiscount;
  return result;
}
export function savings(rules,items){return cartPricing(rules,items).discount;}
export async function serverSavings(sb,env,items,offerId){
  const result=await sb(env,"/rest/v1/settings?key=eq."+COMBO_KEY+"&select=key,value");
  if(!result.ok||!Array.isArray(result.data))throw Error("Cannot verify offer");
  return savings(parse(result.data),items);
}
