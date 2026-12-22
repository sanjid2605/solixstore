import {readCombo, savings} from "./combo.js?v=pair2";
const detail = document.getElementById("pair-detail");
const host = detail || document.getElementById("pair-promo");
const params = new URLSearchParams(location.search);
const preview = detail && params.has("preview");
function unavailable() {
  if (detail) host.innerHTML = '<p class="empty">This Combo Offer is unavailable. <a href="/">Shop products</a></p>';
}
async function show() {
  const rule = preview ? JSON.parse(sessionStorage.getItem("pair-preview")) : await readCombo(db);
  if (!rule?.active || !rule.slug && !preview || rule.ids.length!==2 ||
      (detail && params.has("id") && params.get("id")!==rule.slug)) return unavailable();
  const {data,error} = await db.from("products")
    .select("id,name,price,stock,has_sizes,is_stock_out,product_sizes(size,stock),product_images(position,url)")
    .in("id",rule.ids);
  if (error || data.length!==2) return unavailable();
  const products = rule.ids.map(id=>data.find(p=>p.id===id));
  const items = products.map(p=>({id:p.id,name:p.name,price:Number(p.price),qty:1,
    image:p.product_images.sort((a,b)=>a.position-b.position)[0]?.url || ""}));
  const saving = savings(rule, items);
  if (!saving) return unavailable();
  const regular = items[0].price+items[1].price;
  const choices = products.map(p=>p.is_stock_out ? [] : p.has_sizes ?
    p.product_sizes.filter(s=>s.stock>0) : p.stock>0 ? [{size:"",stock:p.stock}] : []);
  const soldOut = choices.some(list=>!list.length);
  if (!detail && soldOut) return;
  const link = document.createElement("link");
  link.rel="stylesheet"; link.href="/pair.css"; document.head.append(link);
  const url = "/combo?id="+encodeURIComponent(rule.slug);
  const visual = `<div class="pair-art">
    ${items.map(i=>`<img src="${esc(i.image)}" alt="${esc(i.name)}">`).join('<strong aria-hidden="true">+</strong>')}
    <b>Combo Offer</b></div>`;
  const price = `<div class="pair-cost"><s>${money(regular)}</s> <strong>${money(regular-saving)}</strong> <small>Save ${money(saving)}</small></div>`;
  if (!detail) {
    host.innerHTML = `<a class="pair-box" href="${url}">${visual}<div><h2>Combo Offer</h2>${price}<span class="btn btn-primary">Choose sizes →</span></div></a>`;
    return;
  }
  host.innerHTML = `<div class="pair-box">${visual}<form>
    ${preview?'<small>PREVIEW ONLY</small>':''}<h1>Combo Offer</h1>${price}
    ${items.map((i,k)=>`<label>${esc(i.name)}
    <select required aria-label="Size for product ${k+1}">
    ${products[k].has_sizes?'<option value="">Choose size</option>':''}
    ${choices[k].map((s,j)=>`<option value="${j}">${esc(s.size||"Standard")} · ${s.stock} available</option>`).join("")}
    </select></label><label>Quantity<input type="number" required min="1" max="20" value="1"></label>`).join("")}
    <small>One of each makes a pair. Extra items are regular price.</small>
    <p role="status"></p>
    <button class="btn btn-primary" ${preview||soldOut?"disabled":""}>${soldOut?"Out of stock":"Buy combo"}</button>
    </form></div>`;
  const form=host.querySelector("form"), qty=[...form.querySelectorAll("input")], selects=[...form.querySelectorAll("select")];
  function update(){
    const counts = qty.map(el=>Number(el.value));
    const pairs = Math.min(...counts);
    const total = items.reduce((sum,item,k)=>sum+item.price*counts[k],0);
    selects.forEach((el,k)=>qty[k].max=Math.min(20,el.value==="" ? 20 : choices[k][el.value].stock));
    form.querySelector("p").textContent=soldOut?"Unavailable":qty.some(el=>!el.validity.valid)?"Check quantity and stock":
      (counts[0]+counts[1])+" items · Save "+money(pairs*saving)+" · "+money(total-pairs*saving)+" before delivery";
  }
  form.oninput=update;
  update();
  form.onsubmit=e=>{
    e.preventDefault();
    if(preview || soldOut || !form.reportValidity()) return;
    const lines=items.map((item,k)=>({...item,qty:Number(qty[k].value),size:choices[k][selects[k].value].size}));
    sessionStorage.setItem("pair:"+rule.slug,JSON.stringify(lines));
    sessionStorage.setItem("saving:"+rule.slug,String(savings(rule,lines)));
    location.href="/checkout?combo="+encodeURIComponent(rule.slug);
  };
}
show().catch(unavailable);
