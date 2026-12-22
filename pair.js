import {readCombo,live,savings,mergeCombo} from "./combo.js?v=basket9";
const detail=document.getElementById("pair-detail");
function art(images){
  return `<div class="duo-art" style="--designs:${images.length}">${images.map(i=>`<img src="${esc(i.image)}" alt="${esc(i.name)}">`).join("<strong>+</strong>")}<b>Combo Offer</b></div>`;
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
    if(list.length<(r.ids.length===1?1:2))return [];
    const regular=Number(list[0].price)+Number((list[1]||list[0]).price);
    return [{id:"combo:"+r.slug,designIds:list.map(p=>p.id),name:r.name+" Combo Offer "+list.map(p=>p.name).join(" "),tags:r.tags,comboCard:
      `<a data-product="combo:${esc(r.slug)}" class="card duo-card" href="${storeLink("combo",r.name,r.slug)}">${art(list.slice(0,3))}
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
  const base=products[0].price+(products[1]||products[0]).price;
  document.title=rule.name+" | SOLIX";
  if(!preview)updateListingLink("combo",rule.name,rule.slug);
  const extra=String(rule.terms||"").split(/\r?\n/).map(t=>t.trim().replace(/^[•*-]\s+/,"")).filter(Boolean);
  const slides=products.flatMap((p,k)=>data.find(d=>d.id===p.id).product_images
    .filter(i=>i.url).map((i,n)=>({src:i.url,k,n,name:p.name}))).sort((a,b)=>a.n-b.n);
  const photo=(slide)=>`<img src="${esc(slide.src)}" alt="${esc(slide.name)}">`;
  detail.innerHTML=`<section class="product duo">
    <div class="gallery">
      <div class="main-img">${slides.length?photo(slides[0]):"Photo unavailable"}</div>
      ${slides.length>1?`<div class="thumbs">${slides.map((slide,i)=>`<button type="button" aria-label="View design ${slide.k+1}, photo ${slide.n+1}" aria-pressed="${i===0}" class="${i===0?"active":""}">${photo(slide)}</button>`).join("")}</div>`:""}
    </div>
    <div class="info"><h1>${preview?"Preview · ":""}${esc(rule.name)}</h1>
    <div class="price duo-price"></div>
    <h2>Select a pair <span lang="bn">জোড়া সিলেক্ট করুন</span></h2>
    <div class="duo-options">${products.map((p,k)=>`<section aria-label="Design ${k+1}">
      <button class="design-photo" type="button" aria-label="Show design ${k+1} in gallery"><img alt="" src="${esc(p.image)}"></button>
      <div class="sizes">
      ${p.variants.map((v,j)=>`<div class="size duo-row" data-k="${k}" data-j="${j}"><b>${esc(v.size||"Std")}</b>
       <button disabled aria-label="Remove ${esc(v.size)} from design ${k+1}" data-d="-1">−</button><output>0</output>
       <button aria-label="Add ${esc(v.size)} to design ${k+1}" data-d="1">+</button></div>`).join("")}
      </div>
    </section>`).join("")}</div>
    <button type="button" class="pair-terms" aria-haspopup="dialog" aria-controls="pair-policy">Terms &amp; Conditions for Combo Offer</button>
    <dialog id="pair-policy" aria-labelledby="pair-policy-title">
      <div class="policy-head"><h2 id="pair-policy-title">Terms &amp; Conditions for Combo Offer</h2>
        <button type="button" aria-label="Close" autofocus>×</button></div>
      <div class="policy-content" lang="bn">
        <ul>
          <li>জোড়া ছাড়া কম্বো ছাড় প্রযোজ্য নয়। অন্তত ২টি পণ্য নিয়ে একটি জোড়া পূর্ণ করুন।</li>
          <li>${single?"একই ডিজাইনের ২টি পণ্য মিলে এক জোড়া।":"প্রতি জোড়ায় দুটি ভিন্ন ডিজাইন থেকে ১টি করে নিতে হবে। শুধু একই ডিজাইনের পণ্য নিলে এই অফারে ছাড় পাবেন না।"}</li>
          <li>স্টক অনুযায়ী একই বা ভিন্ন সাইজ নিতে পারেন। প্রতিটি সাইজের পাশে + বা − চেপে পরিমাণ বদলান।</li>
          <li>প্রতি জোড়ায় প্রতিটি পণ্যে ${money(rule.off)} করে মোট ${money(2*rule.off)} ছাড়।${products.every(p=>p.price===products[0].price)?" নিয়মিত দাম "+money(base)+", কম্বো মূল্য "+money(base-2*rule.off)+"।":""}</li>
          <li>জোড়া মিলিয়ে ২, ৪, ৬ বা ৮টি নিলে যথাক্রমে ১, ২, ৩ বা ৪ জোড়ায় ছাড় পাবেন।</li>
          <li>জোড়ার বাইরে থাকা পণ্যে নিয়মিত দাম প্রযোজ্য। যেমন, ৩টির মধ্যে এক জোড়া মিললে ২টিতে ছাড় পাবেন, বাকি ১টির দাম নিয়মিত।</li>
          <li>কম্বো ছাড়ের সঙ্গে কুপন ব্যবহার করা যাবে না।</li>
        </ul>
        ${extra.length?'<h3>অতিরিক্ত শর্ত</h3><ul>'+extra.map(t=>"<li>"+esc(t)+"</li>").join("")+'</ul>':""}
      </div>
    </dialog>
    <footer class="actions"><div role="status"></div><button class="duo-buy btn btn-primary" disabled>Add to Cart</button></footer></div></section>`;
  const thumbs=[...detail.querySelectorAll(".thumbs button")];
  function selectSlide(index){
    if(!slides[index])return;
    detail.querySelector(".main-img").innerHTML=photo(slides[index]);
    thumbs.forEach((b,i)=>{
      b.classList.toggle("active",index===i);
      b.setAttribute("aria-pressed",String(index===i));
    });
  }
  thumbs.forEach((b,i)=>b.onclick=()=>selectSlide(i));
  detail.querySelectorAll(".design-photo").forEach((b,k)=>b.onclick=()=>{
    const i=slides.findIndex(s=>s.k===k);
    selectSlide(i);
    thumbs[i]?.scrollIntoView({block:"nearest",inline:"nearest"});
    detail.querySelector(".gallery").scrollIntoView({block:"center"});
  });
  if(!preview)window.showSimilar?.(products,"combo:"+rule.slug,catalog);
  const policy=detail.querySelector("#pair-policy");
  detail.querySelector(".pair-terms").onclick=()=>{
    policy.showModal();
    policy.querySelector(".policy-content").scrollTop=0;
  };
  policy.querySelector("button").onclick=()=>policy.close();
  policy.onclick=e=>{
    if(e.target===policy)policy.close();
  };
  const buy=detail.querySelector(".duo-buy"), status=detail.querySelector("[role=status]");
  const lines=[],limits=new Map();
  const inCart=line=>Number(Cart.get().find(i=>i.id===line.id&&(i.size||"")===(line.size||""))?.qty||0);
  const refreshers=[];
  for(const row of detail.querySelectorAll(".duo-row")){
    const {variants,...item}=products[row.dataset.k],v=variants[row.dataset.j];
    const line={...item,size:v.size,qty:0};
    lines.push(line);
    const [minus,plus]=row.querySelectorAll("button");
    limits.set(item.id+"|"+(v.size||""),v.stock);
    const refresh=()=>{
      const available=Math.max(0,Math.min(20,v.stock)-inCart(line));
      minus.disabled=line.qty===0;
      plus.disabled=line.qty>=available;
      const out=row.querySelector("output");
      out.textContent=line.qty;
      row.classList.toggle("selected",line.qty>0);
    };
    refreshers.push(refresh);
    refresh();
    for(const button of [minus,plus])button.onclick=()=>{
      line.qty+=Number(button.dataset.d);
      refresh();
      update();
    };
  }
  window.addEventListener("pageshow",()=>refreshers.forEach(fn=>fn()));
  function update(){
    const selected=lines.filter(i=>i.qty),count=selected.reduce((n,i)=>n+i.qty,0);
    const total=selected.reduce((n,i)=>n+i.qty*i.price,0),discount=savings([rule],selected);
    const pairs=discount/(2*rule.off);
    const regular=discount?total:base, saving=discount||rule.off*2;
    detail.querySelector(".duo-price").innerHTML=`${!discount&&products.length>2?"From ":""}${money(regular-saving)} <span class="old">${money(regular)}</span><small>Save ${money(saving)}${discount?"":" / pair"}</small>`;
    status.innerHTML=selected.length>20?"Select up to 20 size options":!discount?(single?"Select at least 2 items":"Select 2 different designs"):
      `${count} items · ${pairs} pair${pairs===1?"":"s"} · ${money(total-discount)}`;
    buy.disabled=!!preview||!discount||selected.length>20;
    return {selected,discount};
  }
  update();
  buy.onclick=()=>{
    const {selected,discount}=update();
    if(buy.disabled)return;
    try{
      const merged=mergeCombo(Cart.get(),selected,rule.slug,limits);
      Cart.save(merged);
    }catch(error){showToast(error.message);return;}
    const added=selected.map(i=>({...i}));
    for(const line of lines)line.qty=0;
    refreshers.forEach(fn=>fn());
    update();
    status.innerHTML='Added to cart · <a href="/cart" style="color:var(--accent);text-decoration:underline">View Cart →</a>';
    showToast("Added to cart",true);
    track("add_to_cart",{value:added.reduce((n,i)=>n+i.qty*i.price,0)-discount,items:added});
  };
}
if(detail)show().catch(()=>detail.innerHTML='<p class="empty">Combo unavailable. <a href="/">Shop products</a></p>');
