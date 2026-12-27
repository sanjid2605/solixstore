function simCard(p,badge="") {
  const out = p.is_stock_out || Number(p.total_stock) <= 0;
  const old = p.original_price && Number(p.original_price) > Number(p.price)
    ? `<span class="old">${money(p.original_price)}</span>` : "";
  return `
    <a class="card ${out ? "is-out" : ""}" href="${storeLink("product",p.name,p.id)}">
      <div class="img-wrap">${p.image_url ? `<img src="${esc(p.image_url)}" alt="${esc(p.name)}" loading="lazy" decoding="async">` : ""}</div>
      ${out ? `<span class="badge-out">Stock Out</span>` : ""}
      <div class="card-body">
        <div class="card-name">${esc(p.name)}</div>
        <div class="card-price">${money(p.price)}${old}</div>${out?"":badge}
      </div>
    </a>`;
}


function relatedTokens(name){
  return new Set((String(name).toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)||[])
    .filter(t=>t.length>=3&&!/^\d+$/.test(t)&&!["the","for","and","offer","combo","with","gsm"].includes(t)));
}
async function showSimilar(seeds,currentId,getOffers){
  const box=document.getElementById("similar");
  if(!box)return;
  box.hidden=false;
  box.innerHTML='<h2 class="sec-title" id="related-title">Similar Products</h2><div class="related-body" aria-live="polite">Loading products…</div>';
  const body=box.querySelector(".related-body");
  const seedIds=new Set(seeds.map(p=>p.id));
  const words=new Set(seeds.flatMap(p=>[...relatedTokens(p.name)]));
  function score(item){
    const common=[...relatedTokens(item.name)].filter(t=>words.has(t)).length;
    const shared=seedIds.has(item.id)||item.designIds?.some(id=>seedIds.has(id));
    return (shared?100:0)+common;
  }
  try{
    const [products,offers]=await Promise.allSettled([
      db.from("product_list").select("*")
        .order("created_at",{ascending:false}).limit(1000),
      Promise.resolve().then(getOffers)
    ]);
    const regular=products.value?.data||[];
    const combos=offers.value||[];
    const seen=new Set([currentId]);
    const ranked=[];
    for(const item of [...regular,...combos]){
      if(seen.has(item.id))continue;
      seen.add(item.id);
      const points=score(item);
      if(item.comboCard&&!points)continue;
      const available=item.comboCard||(!item.is_stock_out&&Number(item.total_stock)>0);
      ranked.push({item,rank:points+(available?1000:0)});
    }
    ranked.sort((a,b)=>b.rank-a.rank);
    const related=ranked.filter(p=>p.rank>1000);
    const picks=(related.length?related:ranked).slice(0,8);
    if(!picks.length){
      if(products.status==="rejected"||products.value?.error||offers.status==="rejected")throw Error("Unavailable");
      box.hidden=true;return;
    }
    body.className="related-body grid";
    let ui,rules=[];
    try{ui=await import("./offer-ui.js?v=auto11");rules=await ui.loadOffers(db);}catch{}
    body.innerHTML=picks.map(({item})=>simCard(item,ui?.badge(rules,item)||"")).join("");
  }catch{
    body.innerHTML='Could not load similar products. <button type="button" class="btn btn-ghost">Retry</button>';
    body.querySelector("button").onclick=()=>showSimilar(seeds,currentId,getOffers);
  }
}
