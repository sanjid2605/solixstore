const filter = "(key.eq.quantity_combo,key.like.pair-*)";
function parse(rows) {
  return rows.flatMap(({key,value})=>{
    try {
      const r = JSON.parse(value);
      return r?.active && r.slug && r.ids?.length && Number.isInteger(r.off) && r.off>0
        ? [{...r,key,ids:[...new Set(r.ids)],tags:r.tags||[],name:r.name||"Combo Offer"}] : [];
    } catch { return []; }
  });
}
export async function readCombo(db) {
  const {data,error}=await db.from("settings").select("key,value").or(filter.slice(1,-1));
  if(error) throw error;
  return parse(data);
}
export function live(r,now=Date.now()) {
  return r.active && (!r.start || now>=Date.parse(r.start)) && (!r.end || now<Date.parse(r.end));
}
// Each unit can be used once. Prioritize higher savings, then mixed pairs.
export function savings(rules,items,offerId,onPair) {
  const counts=new Map(), prices=new Map();
  for(const i of items){
    counts.set(i.id,(counts.get(i.id)||0)+Number(i.qty));
    prices.set(i.id,Number(i.price));
  }
  let discount=0;
  const valid=(rules||[]).filter(r=>live(r)&&(!offerId||r.slug===offerId))
    .sort((a,b)=>b.off-a.off || b.ids.length-a.ids.length || a.slug.localeCompare(b.slug));
  for(const rule of valid){
    const ids=rule.ids.filter(id=>prices.get(id)>rule.off && counts.get(id)>0);
    if(rule.ids.length===1 && ids.length){
      const n=counts.get(ids[0]);
      if(onPair)for(let j=0;j+1<n;j+=2)onPair(rule,ids[0],ids[0]);
      discount+=(n-n%2)*rule.off;
      counts.set(ids[0],n%2);
    } else if(ids.length>=2){
      while(true){
        ids.sort((a,b)=>counts.get(b)-counts.get(a)||a.localeCompare(b));
        if(!counts.get(ids[1])) break;
        counts.set(ids[0],counts.get(ids[0])-1);
        counts.set(ids[1],counts.get(ids[1])-1);
        onPair?.(rule,ids[0],ids[1]);
        discount+=2*rule.off;
      }
    }
  }
  return discount;
}
export async function serverSavings(sb,env,items,offerId){
  const result=await sb(env,"/rest/v1/settings?or="+filter+"&select=key,value");
  if(!result.ok) throw new Error("Cannot verify offer");
  return savings(parse(result.data),items,offerId);
}

// Assign the priced units to specific size rows without changing offer eligibility.
export function cartPricing(rules,items,offerId){
  const rows=items.map(i=>({remaining:Number(i.qty),groups:[]}));
  const groups=[];
  const discount=savings(rules,items,offerId,(rule,a,b)=>{
    const key=JSON.stringify([rule.slug,...[a,b].sort()]);
    let group=groups.find(g=>g.key===key);
    if(!group){
      group={key,number:groups.length+1,name:rule.name||"Combo Offer",pairs:0,off:rule.off};
      groups.push(group);
    }
    group.pairs++;
    for(const id of [a,b]){
      const candidates=items.map((i,k)=>k).filter(k=>items[k].id===id&&rows[k].remaining>0);
      const k=candidates.find(k=>items[k].sourceOffer===rule.slug)??candidates[0];
      const row=rows[k];
      row.remaining--;
      let part=row.groups.find(p=>p.group===group);
      if(!part){part={group,qty:0};row.groups.push(part);}
      part.qty++;
    }
  });
  return {discount,rows,groups};
}
export function mergeCombo(cart,selected,slug,limits){
  const merged=cart.map(i=>({...i}));
  for(const item of selected){
    const key=item.id+"|"+(item.size||"");
    const existing=merged.find(i=>i.id===item.id&&(i.size||"")===(item.size||""));
    const qty=Number(existing?.qty||0)+Number(item.qty);
    if(!Number.isInteger(qty)||qty<1||!(qty<=Math.min(20,limits.get(key)))){
      throw Error("Check "+(item.size||"item")+" quantity. You already have "+(existing?.qty||0)+" in your cart.");
    }
    const updated={...item,qty,sourceOffer:slug};
    if(existing)Object.assign(existing,updated);else merged.push(updated);
  }
  if(merged.length>20)throw Error("Your cart can hold up to 20 product and size combinations.");
  return merged;
}
