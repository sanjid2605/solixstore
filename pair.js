import {readCombo,live,savings} from "./combo.js?v=offers3";
const detail=document.getElementById("pair-detail");
function art(images){
  return `<div class="duo-art">${images.map(i=>`<img src="${esc(i.image)}" alt="${esc(i.name)}">`).join("<strong>+</strong>")}<b>Combo Offer</b></div>`;
}
function price(regular,discount){
  return `<s>${money(regular)}</s> <strong>${money(regular-discount)}</strong>`;
}
export async function catalog(){
  const rules=(await readCombo(db)).filter(r=>live(r));
  if(!rules.length)return [];
  const ids=[...new Set(rules.flatMap(r=>r.ids))], products=new Map();
  for(let i=0;i<ids.length;i+=60){
    const {data}=await db.from("product_list").select("id,name,image_url,price,is_stock_out,total_stock").in("id",ids.slice(i,i+60));
    for(const p of data||[])products.set(p.id,{...p,image:p.image_url});
  }
  return rules.flatMap(r=>{
    const list=r.ids.map(id=>products.get(id)).filter(p=>p&&!p.is_stock_out && p.price>r.off && p.total_stock>=(r.ids.length===1?2:1)).sort((a,b)=>a.price-b.price);
    if(r.ids.length===1 && list.length)list.push(list[0]);
    if(list.length<2)return [];
    const regular=Number(list[0].price)+Number(list[1].price);
    return [{name:r.name+" Combo Offer "+list.map(p=>p.name).join(" "),tags:r.tags,comboCard:
      `<a class="card duo-card" href="${storeLink("combo",r.name,r.slug)}">${art(list.slice(0,2))}
      <div class="card-body"><div class="card-name">${esc(r.name)}</div>
      <div class="card-price">${list.length>2?"From ":""}${price(regular,2*r.off)}</div></div></a>`}];
  });
}
async function show(){
  const params=new URLSearchParams(location.search), preview=params.has("preview");
  const rule=preview?JSON.parse(sessionStorage.getItem("pair-preview")):(await readCombo(db)).find(r=>r.slug===listingId());
  if(!rule||!live(rule))throw Error();
  const {data,error}=await db.from("products").select("id,name,price,stock,has_sizes,is_stock_out,product_sizes(size,stock),product_images(position,url)").in("id",rule.ids);
  if(error)throw error;
  const single=rule.ids.length===1;
  const products=rule.ids.map(id=>data.find(p=>p.id===id)).filter(p=>p&&!p.is_stock_out&&p.price>rule.off).map(p=>({
    id:p.id,name:p.name,price:Number(p.price),image:p.product_images.sort((a,b)=>a.position-b.position)[0]?.url||"",
    variants:(p.has_sizes?p.product_sizes:[{size:"",stock:p.stock}]).filter(v=>v.stock>0).sort((a,b)=>["S","M","L","XL","XXL"].indexOf(a.size)-["S","M","L","XL","XXL"].indexOf(b.size))
  })).filter(p=>p.variants.reduce((n,v)=>n+v.stock,0)>=(single?2:1)).sort((a,b)=>a.price-b.price);
  if(products.length<(single?1:2))throw Error();
  const shown=single?[products[0],products[0]]:products.slice(0,2);
  const base=shown[0].price+shown[1].price;
  document.title=rule.name+" | SOLIX";
  if(!preview)updateListingLink("combo",rule.name,rule.slug);
  const extra=String(rule.terms||"").split(/\r?\n/).map(t=>t.trim().replace(/^[•*-]\s+/,"")).filter(Boolean);
  detail.innerHTML=`<section class="duo"><h1>${preview?"Preview · ":""}${esc(rule.name)}</h1>
    ${art(shown)}<div class="duo-price">${products.length>2?"From ":""}${price(base,rule.off*2)} <small>Save ${money(rule.off*2)} / pair</small></div>
    <p>${single?"Choose any two sizes, including the same size.":"Choose one of each design per pair."} Extra items are regular price.</p>
    <div class="duo-options">${products.map((p,k)=>`<section>
      <header><img alt="" src="${esc(p.image)}"><span>${esc(p.name)}</span></header>
      ${p.variants.map((v,j)=>`<div class="duo-row" data-k="${k}" data-j="${j}"><b>${esc(v.size||"Std")}</b>
       <button disabled aria-label="Remove ${esc(v.size)} from design ${k+1}" data-d="-1">−</button><output>0</output>
       <button aria-label="Add ${esc(v.size)} to design ${k+1}" data-d="1">+</button></div>`).join("")}
    </section>`).join("")}</div>
    <details class="pair-terms">
      <summary>Terms &amp; Conditions <span lang="bn">শর্তাবলি</span></summary>
      <ul lang="bn">
        <li>জোড়া ছাড়া কম্বো ছাড় প্রযোজ্য নয়। প্রতি পূর্ণ জোড়ায় ${money(rule.off*2)} ছাড় পাবেন।</li>
        <li>${single?"একই ডিজাইনের দুটি পণ্য নিন।":"প্রতি জোড়ায় দুটি ভিন্ন ডিজাইন থেকে একটি করে পণ্য নিন।"} স্টক অনুযায়ী একই বা ভিন্ন সাইজ বেছে নিতে পারেন।</li>
        <li>২, ৪, ৬ বা ৮টি পণ্য জোড়া মিলিয়ে নিলে যথাক্রমে ১, ২, ৩ বা ৪ জোড়ায় ছাড় পাবেন। জোড়ার বাইরে থাকা পণ্যে নিয়মিত দাম প্রযোজ্য।</li>
        ${extra.map(t=>"<li>"+esc(t)+"</li>").join("")}
      </ul>
    </details>
    <footer><div role="status"></div><button class="duo-buy" disabled>Buy combo</button></footer></section>`;
  const buy=detail.querySelector(".duo-buy"), status=detail.querySelector("[role=status]");
  const lines=[];
  for(const row of detail.querySelectorAll(".duo-row")){
    const {variants,...item}=products[row.dataset.k],v=variants[row.dataset.j];
    const line={...item,size:v.size,qty:0};
    lines.push(line);
    const [minus,plus]=row.querySelectorAll("button");
    for(const button of [minus,plus])button.onclick=()=>{
      line.qty+=Number(button.dataset.d);
      minus.disabled=line.qty===0;
      plus.disabled=line.qty>=Math.min(20,v.stock);
      const out=row.querySelector("output");
      out.textContent=line.qty;
      row.classList.toggle("picked",line.qty>0);
      if(!matchMedia("(prefers-reduced-motion: reduce)").matches)out.animate([{transform:"scale(1.3)"},{transform:"scale(1)"}],{duration:180});
      update();
    };
  }
  function update(){
    const selected=lines.filter(i=>i.qty),count=selected.reduce((n,i)=>n+i.qty,0);
    const total=selected.reduce((n,i)=>n+i.qty*i.price,0),discount=savings([rule],selected);
    const pairs=discount/(2*rule.off);
    status.innerHTML=selected.length>20?"Select up to 20 size options":!discount?(single?"Select at least 2 items":"Select 2 different designs"):
      `${count} items · ${pairs} pair${pairs===1?"":"s"} · Save ${money(discount)}<br>${price(total,discount)}`;
    buy.disabled=!!preview||!discount||selected.length>20;
    return {selected,discount};
  }
  update();
  buy.onclick=()=>{
    const {selected,discount}=update();
    if(buy.disabled)return;
    sessionStorage.setItem("pair:"+rule.slug,JSON.stringify(selected));
    sessionStorage.setItem("saving:"+rule.slug,String(discount));
    location.href="/checkout?combo="+encodeURIComponent(rule.slug);
  };
}
if(detail)show().catch(()=>detail.innerHTML='<p class="empty">Combo unavailable. <a href="/">Shop products</a></p>');
