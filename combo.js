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
export function savings(rules,items,offerId) {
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
      discount+=(n-n%2)*rule.off;
      counts.set(ids[0],n%2);
    } else if(ids.length>=2){
      while(true){
        ids.sort((a,b)=>counts.get(b)-counts.get(a)||a.localeCompare(b));
        if(!counts.get(ids[1])) break;
        counts.set(ids[0],counts.get(ids[0])-1);
        counts.set(ids[1],counts.get(ids[1])-1);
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
