const C = window.SOLIX_CONFIG;
const productionAdmin = ["https://solixbd.me","https://www.solixbd.me","https://solixstore.pages.dev"].includes(location.origin);
// Preview has the full admin interface; block accidental live writes from this client.
function previewFetch(input, init) {
  const url = new URL(typeof input === "string" ? input : input.url || String(input), location.href);
  const method = String(init?.method || input?.method || "GET").toUpperCase();
  const write = !["GET","HEAD","OPTIONS"].includes(method);
  const allowed = url.pathname.startsWith("/auth/v1/") || url.pathname === "/rest/v1/rpc/is_store_admin";
  if (!productionAdmin && url.origin === new URL(C.SUPABASE_URL).origin && write && !allowed) {
    return Promise.resolve(new Response(JSON.stringify({message:"Preview only: changes are not saved to live data.",error:"Preview only"}),{status:403,headers:{"Content-Type":"application/json"}}));
  }
  return window.fetch(input, init);
}
const db = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_KEY, {global:{fetch:previewFetch}});
const SIZES = ["S", "M", "L", "XL", "XXL"];
const TAGS = { featured: "Featured", new: "New arrival", top: "Top selling" };
const $ = id => document.getElementById(id);
const money = n => C.CURRENCY + Number(n || 0).toLocaleString("en-US");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad2 = n => String(n).padStart(2, "0");

function toast(msg, ok) {
  document.querySelectorAll(".toast-error").forEach(t => t.remove());
  const t = document.createElement("div");
  t.className = "toast-error" + (ok ? " toast-ok" : "");
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

// Allow opening and editing forms locally, but intercept all persistent actions in preview.
if (!productionAdmin) {
  const writeButtons = new Set(["bulk-sel","bulk-all","bc-apply","bc-remove","m-save","r-save","cm-save","oc-save","b-size-save","layout-publish","mo-save"]);
  document.addEventListener("click", e => {
    const button=e.target.closest("button");
    if(!button)return;
    if(writeButtons.has(button.id) || ["out","del"].includes(button.dataset.a) ||
      button.hasAttribute("data-oid") || button.dataset.ca==="del" || button.dataset.oa==="del" || button.hasAttribute("data-ba")) {
      e.preventDefault();e.stopImmediatePropagation();
      toast("Preview only — use the live Admin Panel to save actual changes.");
    }
  },true);
  document.addEventListener("change",e=>{
    if(e.target.id==="b-files"){e.stopImmediatePropagation();e.target.value="";toast("Banner uploads are disabled in preview.");}
  },true);
}

function beep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.connect(g); g.connect(ctx.destination);
    o.frequency.value = 880; g.gain.value = 0.15;
    o.start(); o.stop(ctx.currentTime + 0.35);
  } catch (e) {}
}

/* ================= AUTH ================= */
async function authorizeAdmin() {
  const {data,error} = await db.rpc("is_store_admin");
  if (!error && data === true) { showApp(); return; }
  await db.auth.signOut();
  $("login").classList.remove("hidden");
  $("app").classList.add("hidden");
  toast(error ? "Could not verify admin access. Try again." : "This account is not an authorized store admin.");
}
async function init() {
  const { data } = await db.auth.getSession();
  if (data.session) await authorizeAdmin();
  else { $("login").classList.remove("hidden"); $("app").classList.add("hidden"); }
}
$("login-btn").onclick = async () => {
  const button=$("login-btn");button.disabled=true;
  try {
    const { error } = await db.auth.signInWithPassword({ email: $("email").value.trim(), password: $("password").value });
    if (error) return toast("Login failed: " + error.message);
    await authorizeAdmin();
  } catch(e) {toast("Login could not be completed. Try again.");}
  finally {button.disabled=false;}
};
$("password").addEventListener("keydown", e => { if (e.key === "Enter") $("login-btn").click(); });
$("logout").onclick = async () => { await db.auth.signOut(); location.reload(); };

let started = false;
let newCount = 0;
function showApp() {
  $("login").classList.add("hidden");
  $("app").classList.remove("hidden");
  if (started) return;
  started = true;
  if (!productionAdmin) $("preview-admin-note").classList.remove("hidden");
  loadChartsList();
  loadProducts();
  loadOrders();
  if (!productionAdmin) return;
  db.channel("orders-live")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "orders" }, () => {
      newCount++;
      const b = $("order-badge");
      b.textContent = newCount; b.classList.remove("hidden");
      beep(); toast("New order received!", true);
      loadOrders();
    })
    .subscribe();
}

const storeSwitch = $("store-closed");
let storeBusy = false;
async function loadStoreStatus(save = false) {
  if (storeBusy) return;
  storeBusy = storeSwitch.disabled = true;
  const status = $("store-status");
  status.textContent = save ? "Saving…" : "Loading…";
  try {
    const table = db.from("settings");
    const query = save
      ? table.upsert({key:"store_closed",value:String(storeSwitch.checked)}).select("value").single()
      : table.select("value").eq("key","store_closed").maybeSingle();
    const {data,error} = await query;
    if (error) throw error;
    storeSwitch.checked = data?.value === "true";
    status.textContent = storeSwitch.checked ? "ON · Website closed" : "OFF · Website open";
    storeSwitch.disabled = false;
  } catch {
    if (save) storeSwitch.checked = !storeSwitch.checked;
    status.textContent = "Status unconfirmed. Reopen this tab to refresh.";
  } finally { storeBusy = false; }
}
storeSwitch.onchange = () => loadStoreStatus(true);

const comboModule = import("./combo.js?v=offers3");
let editingPair=null, comboBusy=false;
const pairBoxes=()=>[...$("combo-list").querySelectorAll("input:checked")];
function pairPrice(){
  const boxes=pairBoxes(), off=Number($("combo-off").value);
  const prices=boxes.map(b=>Number(b.dataset.price)).sort((a,b)=>a-b);
  const regular=prices[0]+(prices[1]??prices[0]);
  $("pair-price").textContent=!boxes.length?"Select products":(boxes.length>2?"From ":"")+money(regular)+" → "+money(regular-2*off)+" per pair";
}
function editPair(r=null){
  editingPair=r;
  $("combo-mode").textContent=r?"Edit combo":"New combo";
  $("combo-name").value=r?.name||"Combo Offer";
  $("combo-off").value=r?.off||100;
  $("combo-terms").value=r?.terms||"";
  $("legacy-dates").hidden=!(r?.start||r?.end);
  $("keep-dates").checked=!$("legacy-dates").hidden;
  $("legacy-dates").querySelector("span").textContent=[r?.start,r?.end].filter(Boolean).map(v=>new Date(v).toLocaleString()).join(" – ");
  for(const box of $("combo-list").querySelectorAll("input")) box.checked=!!r?.ids.includes(box.value);
  for(const box of $("combo-tags").querySelectorAll("input")) box.checked=!!r?.tags.includes(box.value);
  pairPrice();
}
$("combo-form").oninput=pairPrice;
$("pair-reset").onclick=()=>editPair();
function sortSavedCombos(){
  const list=$("combo-saved"),order=$("combo-sort").value==="asc"?1:-1;
  list.append(...Array.from(list.children).sort((a,b)=>order*(Number(a.dataset.saved)-Number(b.dataset.saved))));
}
$("combo-sort").onchange=sortSavedCombos;
async function loadCombo(){
  if(comboBusy)return;
  comboBusy=$("combo-controls").disabled=true;
  $("combo-status").textContent="Loading…";
  try{
    const [rules,products]=await Promise.all([(await comboModule).readCombo(db),db.from("product_list").select("id,name,price,image_url").order("name")]);
    if(products.error)throw products.error;
    $("combo-list").innerHTML=products.data.map(p=>`<label><input type="checkbox" value="${esc(p.id)}" data-price="${Number(p.price)}">${p.image_url?'<img loading="lazy" alt="" src="'+esc(p.image_url)+'">':''}${esc(p.name)} · ${money(p.price)}</label>`).join("");
    $("combo-saved").replaceChildren();
    const itemMap=new Map(products.data.map(p=>[p.id,p]));
    for(const [i,r] of rules.entries()){
      const row=document.createElement("article");
      row.dataset.saved=r.createdAt||r.savedOrder||i+1;
      const thumbs=r.ids.map(id=>{
        const p=itemMap.get(id);
        return p?.image_url?'<img loading="lazy" alt="'+esc(p.name)+'" title="'+esc(p.name)+'" src="'+esc(p.image_url)+'">':esc(p?.name||"Unavailable");
      }).join("");
      row.innerHTML=`<a target="_blank" rel="noopener" href="${storeLink("combo",r.name,r.slug)}"><span class="pair-images">${thumbs}</span>${esc(r.name)} ↗</a><span>${money(r.off*2)} off / pair</span><button class="mini">Edit</button><button class="mini danger">Delete</button>`;
      row.querySelector("button").onclick=()=>{editPair(r);$("combo-form").scrollIntoView({block:"start"});};
      row.querySelector(".danger").onclick=async()=>{
        if(comboBusy||!confirm("Delete "+r.name+"? The original products and stock will stay unchanged."))return;
        comboBusy=$("combo-controls").disabled=true;
        try{
          const {error}=await db.from("settings").delete().eq("key",r.key).select("key").single();
          if(error)throw error;
          row.remove();
          if(editingPair?.key===r.key)editPair();
          toast("Combo deleted",true);
        }catch{toast("Could not delete combo");}
        finally{comboBusy=$("combo-controls").disabled=false;}
      };
      $("combo-saved").append(row);
    }
    sortSavedCombos();
    editPair();
    $("combo-status").textContent="Save to list a combo immediately. Open its name to view the product.";
    $("combo-controls").disabled=false;
  }catch{$("combo-status").textContent="Could not load combos. Reopen this tab to retry.";}
  finally{comboBusy=false;}
}
function draftPair(){
  const boxes=pairBoxes(), off=Number($("combo-off").value), name=$("combo-name").value.trim();
  if(!name||!boxes.length||!Number.isInteger(off)||off<1||boxes.some(b=>Number(b.dataset.price)<=off)){
    toast("Enter a name and select products priced above the discount.");return;
  }
  return {name,off,...(editingPair?.savedOrder?{savedOrder:editingPair.savedOrder}:{createdAt:editingPair?.createdAt||Date.now()}),terms:$("combo-terms").value.trim(),active:true,slug:editingPair?.slug||crypto.randomUUID(),ids:boxes.map(b=>b.value),
    tags:[...$("combo-tags").querySelectorAll("input:checked")].map(b=>b.value),
    start:$("keep-dates").checked?editingPair?.start:null,end:$("keep-dates").checked?editingPair?.end:null};
}
$("pair-preview").onclick=()=>{
  const r=draftPair();if(!r)return;
  sessionStorage.setItem("pair-preview",JSON.stringify({...r,start:null,end:null}));
  window.open("/combo?preview=1","_blank");
};
$("combo-form").onsubmit=async event=>{
  event.preventDefault();
  if(comboBusy)return;
  const rule=draftPair();if(!rule)return;
  comboBusy=$("combo-controls").disabled=true;
  try{
    const table=db.from("settings"), value=JSON.stringify(rule);
    const write=editingPair?table.update({value}).eq("key",editingPair.key):table.insert({key:"pair-"+rule.slug,value});
    const {error}=await write.select("key").single();
    if(error)throw error;
    toast("Combo saved",true);
  }catch{toast("Save failed. Please retry.");return;}
  finally{comboBusy=$("combo-controls").disabled=false;}
  await loadCombo();
};

document.querySelectorAll(".tab[data-tab]").forEach(b => {
  b.onclick = () => {
    document.querySelectorAll(".tab[data-tab]").forEach(x => x.classList.remove("active"));
    b.classList.add("active");
    ["products", "orders", "sales", "offer", "banner", "charts", "layout", "coupons", "combo", "store"].forEach(n => $("tab-" + n).classList.toggle("hidden", n !== b.dataset.tab));
    if (b.dataset.tab === "orders") { newCount = 0; $("order-badge").classList.add("hidden"); loadOrders(); }
    if (b.dataset.tab === "sales") loadSales();
    if (b.dataset.tab === "offer") loadOfferTab();
    if (b.dataset.tab === "banner") loadBanners();
    if (b.dataset.tab === "coupons") loadCoupons();
    if (b.dataset.tab === "charts") loadChartsTab();
    if (b.dataset.tab === "combo") loadCombo();
    if (b.dataset.tab === "store") loadStoreStatus();
  };
});

/* ================= PRODUCT LIST ================= */
let limit = 50, search = "", cache = {};
const sel = new Set();
const totalOf = p => p.has_sizes ? (p.product_sizes || []).reduce((n, s) => n + s.stock, 0) : p.stock;

async function loadProducts() {
  let q = db.from("products")
    .select("*, product_sizes(size,stock), product_images(id,url,thumb_url,position)")
    .order("created_at", { ascending: false }).limit(limit);
  if (search) q = q.ilike("name", "%" + search + "%");
  const { data, error } = await q;
  if (error) return ($("plist").innerHTML = `<p class="empty">Error loading products</p>`);

  cache = {};
  data.forEach(p => { cache[p.id] = p; });
  $("more").classList.toggle("hidden", data.length < limit);

  if (!data.length) return ($("plist").innerHTML = `<p class="empty">No products. Press + Add.</p>`);

  $("plist").innerHTML = data.map(p => {
    const imgs = (p.product_images || []).sort((a, b) => a.position - b.position);
    const total = totalOf(p);
    const out = p.is_stock_out || total <= 0;
    const sizeText = p.has_sizes
      ? SIZES.map(s => s + ":" + (((p.product_sizes || []).find(x => x.size === s) || {}).stock || 0)).join("  ")
      : "No sizes";
    const chips = [...(p.tags || []).map(t => TAGS[t]).filter(Boolean), p.offer_id ? "In offer" : null]
      .filter(Boolean).concat(p.size_chart_id && chartName(p.size_chart_id) ? ["Chart: " + chartName(p.size_chart_id)] : []).map(t => `<span class="chip">${esc(t)}</span>`).join("");
    return `
      <div class="row">
        <input type="checkbox" data-sel="${p.id}" ${sel.has(p.id) ? "checked" : ""}>
        ${imgs[0] ? `<img src="${esc(imgs[0].url)}" loading="lazy" alt="">` : `<div class="noimg"></div>`}
        <div>
          <div style="font-weight:600">${esc(p.name)}</div>
          <div class="muted">${money(p.price)}${p.original_price ? " (was " + money(p.original_price) + ")" : ""}</div>
          <div class="muted">${sizeText} | Total: ${total} ${out ? "| <b style='color:#ff6b78'>STOCK OUT</b>" : ""}</div>
          <div>${chips}</div>
        </div>
        <div class="btns">
          <button class="mini" data-a="edit" data-id="${p.id}">Edit</button>
          <button class="mini" data-a="restock" data-id="${p.id}">Restock</button>
          <button class="mini ${p.is_stock_out ? "on" : ""}" data-a="out" data-id="${p.id}">${p.is_stock_out ? "Back in stock" : "Mark Stock Out"}</button>
          <button class="mini danger" data-a="del" data-id="${p.id}">Delete</button>
        </div>
      </div>`;
  }).join("");
}

$("plist").onclick = async e => {
  const cb = e.target.closest("input[data-sel]");
  if (cb) { cb.checked ? sel.add(cb.dataset.sel) : sel.delete(cb.dataset.sel); return; }

  const b = e.target.closest("button[data-a]");
  if (!b) return;
  const p = cache[b.dataset.id];
  if (!p) return;

  if (b.dataset.a === "edit") openForm(p);
  if (b.dataset.a === "restock") openRestock(p);

  if (b.dataset.a === "out") {
    const next = !p.is_stock_out;
    const { error } = await db.from("products").update({ is_stock_out: next }).eq("id", p.id);
    if (error) return toast("Update failed");
    await loadProducts();
    if (!next && totalOf(p) <= 0) {
      toast("Product is back. Now add stock for the sizes.", true);
      openRestock(cache[p.id] || p);
    }
  }

  if (b.dataset.a === "del") {
    if (!confirm("Delete this product permanently?")) return;
    await removeFiles((p.product_images || []).flatMap(i => [i.url, i.thumb_url]).filter(Boolean));
    const { error } = await db.from("products").delete().eq("id", p.id);
    if (error) toast("Delete failed");
    else { sel.delete(p.id); toast("Deleted", true); loadProducts(); }
  }
};

let st;
$("search").oninput = e => {
  clearTimeout(st);
  st = setTimeout(() => { search = e.target.value.trim().replace(/[%_\\]/g, ""); limit = 50; loadProducts(); }, 350);
};
$("more").onclick = () => { limit += 50; loadProducts(); };

/* ================= BULK PRICE ================= */
$("sel-all").onchange = e => {
  document.querySelectorAll("#plist input[data-sel]").forEach(cb => {
    cb.checked = e.target.checked;
    e.target.checked ? sel.add(cb.dataset.sel) : sel.delete(cb.dataset.sel);
  });
};

/* original price is always required; the offer price is optional */
function pricePair(origStr, offerStr) {
  const orig = parseFloat(origStr);
  if (isNaN(orig) || orig <= 0) return { error: "Enter the original price" };
  if (String(offerStr).trim() === "") return { price: orig, original_price: null };
  const offer = parseFloat(offerStr);
  if (isNaN(offer) || offer < 0) return { error: "The offer price is not valid" };
  if (offer >= orig) return { error: "The offer price must be lower than the original price" };
  return { price: offer, original_price: orig };
}

async function bulkPrice(all) {
  const pp = pricePair($("bulk-old").value, $("bulk-price").value);
  if (pp.error) return toast(pp.error);
  const patch = { price: pp.price, original_price: pp.original_price };
  const what = pp.original_price ? "original " + money(pp.original_price) + ", offer " + money(pp.price) : "price " + money(pp.price);
  const ids = [...sel];

  if (all) {
    if (!confirm("Set EVERY product to " + what + "? This cannot be undone.")) return;
    const { error } = await db.from("products").update(patch).gte("price", 0);
    if (error) return toast("Update failed: " + error.message);
  } else {
    if (!ids.length) return toast("Tick some products first");
    if (!confirm("Set " + ids.length + " product(s) to " + what + "?")) return;
    for (let i = 0; i < ids.length; i += 100) {
      const { error } = await db.from("products").update(patch).in("id", ids.slice(i, i + 100));
      if (error) return toast("Update failed: " + error.message);
    }
  }
  toast("Prices updated", true);
  loadProducts();
}
$("bulk-sel").onclick = () => bulkPrice(false);
$("bulk-all").onclick = () => bulkPrice(true);

/* ================= PRODUCT FORM ================= */
let editingId = null, imgs = [], removed = [];

function recalcTotal() {
  const t = $("f-has").checked
    ? SIZES.reduce((n, s) => n + (parseInt($("st-" + s).value) || 0), 0)
    : (parseInt($("f-stock").value) || 0);
  $("f-total").textContent = t;
}
function toggleSizes() {
  $("sizes-box").classList.toggle("hidden", !$("f-has").checked);
  $("nosize-box").classList.toggle("hidden", $("f-has").checked);
  recalcTotal();
}
["f-has", "f-stock", ...SIZES.map(s => "st-" + s)].forEach(id => { $(id).oninput = toggleSizes; $(id).onchange = toggleSizes; });

let rackPhoto=null, rackDirty=false, rackSession=0;
function openForm(p) {
  const session=++rackSession;
  rackPhoto=null; rackDirty=false;
  if(p) db.from("settings").select("value").eq("key","rack_photo_"+p.id).maybeSingle().then(({data,error})=>{
    if(session!==rackSession||rackDirty)return;
    if(error){toast("Rack photo could not be loaded");return}
    rackPhoto=imgs.find(im=>im.url===data?.value)||null;
    renderImgs();
  });
  editingId = p ? p.id : null;
  removed = [];
  $("m-title").textContent = p ? "Edit product" : "Add product";
  $("f-name").value = p ? p.name : "";
  const hasOffer = !!(p && p.original_price && Number(p.original_price) > Number(p.price));
  $("f-old").value = p ? (hasOffer ? p.original_price : p.price) : "";
  $("f-price").value = hasOffer ? p.price : "";
  $("f-chart").value = p && p.size_chart_id ? p.size_chart_id : "";
  $("f-weight").value = p && p.weight_grams ? p.weight_grams : 250;
  $("f-has").checked = p ? p.has_sizes : true;
  $("f-stock").value = p ? p.stock : 0;
  $("f-out").checked = p ? p.is_stock_out : false;
  const tg = (p && p.tags) || [];
  $("f-tag-featured").checked = tg.includes("featured");
  $("f-tag-new").checked = tg.includes("new");
  $("f-tag-top").checked = tg.includes("top");
  SIZES.forEach(s => {
    const r = p ? (p.product_sizes || []).find(x => x.size === s) : null;
    $("st-" + s).value = r ? r.stock : 0;
  });
  imgs = p ? (p.product_images || []).sort((a, b) => a.position - b.position).map(i => ({ id: i.id, url: i.url, thumb_url: i.thumb_url })) : [];
  $("f-files").value = "";
  renderImgs();
  toggleSizes();
  $("modal").classList.remove("hidden");
}
$("add-product").onclick = () => openForm(null);
$("m-cancel").onclick = () => $("modal").classList.add("hidden");

function renderImgs() {
  $("img-list").innerHTML = imgs.map((im, i) => `
    <div class="img-item">
      <img src="${esc(im.url)}" alt="">
      <button type="button" class="mini ${i === 0 ? "on" : ""}" data-i="${i}" data-a="main">${i === 0 ? "Main" : "Make main"}</button>
      <button type="button" class="mini ${rackPhoto===im?"on":""}" data-i="${i}" data-a="rack" aria-pressed="${rackPhoto===im}">${rackPhoto===im?"Rack ✓ · Reset":"Use on rack"}</button>
      <button type="button" class="mini danger" data-i="${i}" data-a="rm">Remove</button>
    </div>`).join("");
}
$("img-list").onclick = e => {
  const b = e.target.closest("button[data-a]");
  if (!b) return;
  const i = Number(b.dataset.i);
  if (b.dataset.a === "rack") {rackDirty=true;rackPhoto=rackPhoto===imgs[i]?null:imgs[i];}
  if (b.dataset.a === "rm" && rackPhoto===imgs[i]) {rackPhoto=null;rackDirty=true;}
  if (b.dataset.a === "main") imgs.unshift(imgs.splice(i, 1)[0]);
  if (b.dataset.a === "rm") { const r = imgs.splice(i, 1)[0]; if (r.id) removed.push(r); }
  renderImgs();
};
$("f-files").onchange = e => {
  Array.from(e.target.files).forEach(f => imgs.push({ file: f, url: URL.createObjectURL(f) }));
  e.target.value = "";
  renderImgs();
};

/* ---------- images ---------- */
/* resize to "max" pixels and lower the quality until the file is under "maxBytes" */
async function shrinkTo(file, max, quality, maxBytes) {
  const bmp = await createImageBitmap(file);
  const r = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * r); c.height = Math.round(bmp.height * r);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  const enc = q => new Promise(res => c.toBlob(res, "image/webp", q));
  let q = quality, blob = await enc(q);
  while (maxBytes && blob && blob.size > maxBytes && q > 0.45) {
    q = Math.round((q - 0.08) * 100) / 100;
    blob = await enc(q);
  }
  return blob;
}
async function removeFiles(urls) {
  const paths = urls.map(u => (u.split("/product-images/")[1] || "")).filter(Boolean);
  if (paths.length) await db.storage.from("product-images").remove(paths);
}

/* ---------- save product ---------- */
$("m-save").onclick = async () => {
  const name = $("f-name").value.trim();
  const pp = pricePair($("f-old").value, $("f-price").value);
  if (!name) return toast("Enter product name");
  if (pp.error) return toast(pp.error);
  if (!imgs.length) return toast("Add at least one image");

  const has = $("f-has").checked;
  const tags = [];
  if ($("f-tag-featured").checked) tags.push("featured");
  if ($("f-tag-new").checked) tags.push("new");
  if ($("f-tag-top").checked) tags.push("top");

  const row = {
    name, price: pp.price,
    original_price: pp.original_price,
    size_chart_id: $("f-chart").value || null,
    weight_grams: Math.max(1, parseInt($("f-weight").value) || 250),
    has_sizes: has,
    stock: has ? 0 : Math.max(0, parseInt($("f-stock").value) || 0),
    is_stock_out: $("f-out").checked,
    tags
  };

  const btn = $("m-save");
  btn.disabled = true; btn.textContent = "Saving...";
  try {
    let pid = editingId;
    if (pid) {
      const { error } = await db.from("products").update(row).eq("id", pid);
      if (error) throw error;
    } else {
      const { data, error } = await db.from("products").insert(row).select("id").single();
      if (error) throw error;
      pid = data.id;
    }

    if (has) {
      const rows = SIZES.map(s => ({ product_id: pid, size: s, stock: Math.max(0, parseInt($("st-" + s).value) || 0) }));
      const { error } = await db.from("product_sizes").upsert(rows, { onConflict: "product_id,size" });
      if (error) throw error;
    }

    if (removed.length) {
      await db.from("product_images").delete().in("id", removed.map(r => r.id));
      await removeFiles(removed.flatMap(r => [r.url, r.thumb_url]).filter(Boolean));
    }

    for (let i = 0; i < imgs.length; i++) {
      const im = imgs[i];
      if (im.id) {
        await db.from("product_images").update({ position: i }).eq("id", im.id);
      } else {
        const stamp = Date.now() + "-" + i;
        const big = await shrinkTo(im.file, 1000, 0.82, 180000);   // product page: 1000px, about 180 KB at most
        const small = await shrinkTo(im.file, 420, 0.78, 40000);   // shop grid: 420px, about 40 KB at most
        const pathBig = pid + "/" + stamp + ".webp";
        const pathSmall = pid + "/" + stamp + "-t.webp";
        const up = await db.storage.from("product-images").upload(pathBig, big, { contentType: "image/webp", cacheControl: "31536000" });
        if (up.error) throw up.error;
        const up2 = await db.storage.from("product-images").upload(pathSmall, small, { contentType: "image/webp", cacheControl: "31536000" });
        if (up2.error) throw up2.error;
        const url = db.storage.from("product-images").getPublicUrl(pathBig).data.publicUrl;
        const thumb_url = db.storage.from("product-images").getPublicUrl(pathSmall).data.publicUrl;
        let ins = await db.from("product_images").insert({ product_id: pid, url, thumb_url, position: i });
        if (ins.error && /thumb_url/.test(ins.error.message || "")) {
          ins = await db.from("product_images").insert({ product_id: pid, url, position: i });
        }
        if (ins.error) throw ins.error;
        im.savedUrl=url;
      }
    }

    let rackError=false;
    if(rackDirty){
      const key="rack_photo_"+pid;
      try {
        const value=rackPhoto?.savedUrl||rackPhoto?.url;
        const result=value?await db.from("settings").upsert({key,value},{onConflict:"key"}).select("key").single()
          :await db.from("settings").delete().eq("key",key);
        rackError=!!result.error;
      }catch{rackError=true}
    }
    if(rackError)toast("Product saved. Rack photo was not updated. Reopen to retry.");
    else toast("Saved", true);
    $("modal").classList.add("hidden");
    loadProducts();
  } catch (err) {
    console.error(err);
    toast("Save failed: " + (err.message || "error"));
  }
  btn.disabled = false; btn.textContent = "Save";
};

/* ================= RESTOCK (quick size stock) ================= */
let restockP = null;

function recalcR() {
  const t = restockP && restockP.has_sizes
    ? SIZES.reduce((n, s) => n + (parseInt($("rs-" + s).value) || 0), 0)
    : (parseInt($("r-stock").value) || 0);
  $("r-total").textContent = t;
}
[...SIZES.map(s => "rs-" + s), "r-stock"].forEach(id => { $(id).oninput = recalcR; });

function openRestock(p) {
  restockP = p;
  $("r-title").textContent = "Restock: " + p.name;
  $("r-sizes-box").classList.toggle("hidden", !p.has_sizes);
  $("r-nosize-box").classList.toggle("hidden", !!p.has_sizes);
  SIZES.forEach(s => {
    const r = (p.product_sizes || []).find(x => x.size === s);
    $("rs-" + s).value = r ? r.stock : 0;
  });
  $("r-stock").value = p.stock || 0;
  recalcR();
  $("rmodal").classList.remove("hidden");
}
$("r-cancel").onclick = () => $("rmodal").classList.add("hidden");

$("r-save").onclick = async () => {
  const p = restockP;
  if (!p) return;
  const btn = $("r-save");
  btn.disabled = true;
  try {
    if (p.has_sizes) {
      const rows = SIZES.map(s => ({ product_id: p.id, size: s, stock: Math.max(0, parseInt($("rs-" + s).value) || 0) }));
      const r1 = await db.from("product_sizes").upsert(rows, { onConflict: "product_id,size" });
      if (r1.error) throw r1.error;
    } else {
      const r2 = await db.from("products").update({ stock: Math.max(0, parseInt($("r-stock").value) || 0) }).eq("id", p.id);
      if (r2.error) throw r2.error;
    }
    const r3 = await db.from("products").update({ is_stock_out: false }).eq("id", p.id);
    if (r3.error) throw r3.error;
    toast("Stock saved", true);
    $("rmodal").classList.add("hidden");
    loadProducts();
  } catch (err) {
    toast("Save failed: " + (err.message || "error"));
  }
  btn.disabled = false;
};

/* ================= MANUAL / MESSENGER ORDERS ================= */
let manualProducts = {}, manualRule, manualCombo = 0, manualCalculator;
let manualItems = [];
let manualCreated = null;

function manualFill(select, list, placeholder) {
  select.innerHTML = `<option value="">${placeholder}</option>` + list.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join("");
  select.disabled = !list.length;
}
function manualSelectedText(select) {
  return select.value ? select.options[select.selectedIndex].text : "";
}
async function manualApi(url, options) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Could not complete the request.");
  return data;
}
function renderManualItems() {
  const subtotal = manualItems.reduce((sum, item) => sum + item.price * item.qty, 0);
  manualCombo = manualCalculator?.savings(manualRule, manualItems) || 0;
  const field = $("mo-discount");
  if (manualCombo || field.disabled) field.value = manualCombo;
  field.disabled = !!manualCombo;
  $("mo-subtotal").textContent = money(subtotal) + (manualCombo ? " − Combo " + money(manualCombo) : "");
  $("mo-items").innerHTML = manualItems.length ? manualItems.map((item, index) => `
    <div class="manual-line">
      <span><b>${esc(item.name)}</b>${item.size ? " (" + esc(item.size) + ")" : ""}</span>
      <span>${item.qty} × ${money(item.price)}</span>
      <button class="mini danger" type="button" data-mo-remove="${index}">Remove</button>
    </div>`).join("") : '<p class="hint">Add at least one product to the order.</p>';
}
async function loadManualProducts() {
  const result = await db.from("products")
    .select("id,name,price,has_sizes,is_stock_out,stock,product_sizes(size,stock)")
    .order("name", { ascending: true });
  if (result.error) throw result.error;
  manualProducts = {};
  (result.data || []).forEach(p => { manualProducts[p.id] = p; });
  const available = (result.data || []).filter(p => !p.is_stock_out);
  manualFill($("mo-product"), available, "Select product");
}
function refreshManualSizes() {
  const product = manualProducts[$("mo-product").value];
  if (!product || !product.has_sizes) {
    $("mo-size").innerHTML = '<option value="">Standard</option>';
    $("mo-size").disabled = true;
    return;
  }
  const sizes = (product.product_sizes || []).filter(row => Number(row.stock) > 0);
  manualFill($("mo-size"), sizes.map(row => ({ id: row.size, name: row.size + " (" + row.stock + " in stock)" })), "Select size");
}
async function loadManualCities() {
  $("mo-city").innerHTML = '<option value="">Loading cities…</option>';
  try {
    const data = await manualApi("/api/locations?type=cities");
    manualFill($("mo-city"), data.items || [], "Select city");
  } catch (error) {
    $("mo-city").innerHTML = '<option value="">Could not load cities</option>';
    toast(error.message);
  }
}
function resetManualOrder() {
  manualItems = []; manualCreated = null;
  ["mo-name","mo-phone","mo-location"].forEach(id => { $(id).value = ""; });
  $("mo-qty").value = 1;
  $("mo-delivery").value = 0;
  $("mo-discount").value = 0;
  $("mo-pathao").checked = false;
  $("mo-pathao-fields").classList.add("hidden");
  $("mo-self-fields").classList.remove("hidden");
  $("mo-result").classList.add("hidden");
  $("mo-save").classList.remove("hidden");
  renderManualItems();
}
$("manual-order-new").onclick = async () => {
  resetManualOrder();
  $("manual-order-modal").classList.remove("hidden");
  try {
    manualCalculator = await comboModule;
    manualRule = await manualCalculator.readCombo(db);
    await loadManualProducts();
    renderManualItems();
  } catch (error) { toast("Could not load products: " + error.message); }
};
$("mo-cancel").onclick = () => $("manual-order-modal").classList.add("hidden");
$("mo-product").onchange = refreshManualSizes;
$("mo-items").onclick = event => {
  const button = event.target.closest("[data-mo-remove]");
  if (!button) return;
  manualItems.splice(Number(button.dataset.moRemove), 1);
  renderManualItems();
};
$("mo-add-item").onclick = () => {
  const product = manualProducts[$("mo-product").value];
  const qty = Number.parseInt($("mo-qty").value, 10);
  if (!product) return toast("Select a product.");
  if (!(qty >= 1 && qty <= 20)) return toast("Enter a valid quantity.");
  let size = "";
  if (product.has_sizes) {
    size = $("mo-size").value;
    if (!size) return toast("Select a size.");
    const stock = Number((product.product_sizes || []).find(row => row.size === size)?.stock || 0);
    const already = manualItems.filter(item => item.id === product.id && item.size === size).reduce((sum, item) => sum + item.qty, 0);
    if (qty + already > stock) return toast("Not enough stock for this size.");
  } else {
    const already = manualItems.filter(item => item.id === product.id).reduce((sum, item) => sum + item.qty, 0);
    if (qty + already > Number(product.stock || 0)) return toast("Not enough stock.");
  }
  const existing = manualItems.find(item => item.id === product.id && item.size === size);
  if (existing) existing.qty += qty;
  else manualItems.push({ id: product.id, name: product.name, size, qty, price: Number(product.price) });
  renderManualItems();
};
$("mo-pathao").onchange = async event => {
  const enabled = event.target.checked;
  $("mo-pathao-fields").classList.toggle("hidden", !enabled);
  $("mo-self-fields").classList.toggle("hidden", enabled);
  if (enabled && !$("mo-city").options.length || enabled && !$("mo-city").value) await loadManualCities();
};
$("mo-city").onchange = async () => {
  manualFill($("mo-zone"), [], "Select zone");
  manualFill($("mo-area"), [], "Select area");
  if (!$("mo-city").value) return;
  $("mo-zone").innerHTML = '<option value="">Loading zones…</option>';
  try {
    const data = await manualApi("/api/locations?type=zones&city=" + encodeURIComponent($("mo-city").value));
    manualFill($("mo-zone"), data.items || [], "Select zone");
  } catch (error) { toast(error.message); }
};
$("mo-zone").onchange = async () => {
  manualFill($("mo-area"), [], "Select area");
  if (!$("mo-zone").value) return;
  try {
    const data = await manualApi("/api/locations?type=areas&zone=" + encodeURIComponent($("mo-zone").value));
    manualFill($("mo-area"), data.items || [], "Select area");
  } catch (error) { toast(error.message); }
};
async function getAdminReceipt(orderId, phone, format) {
  const data = await manualApi("/api/check-order", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orderId, phone })
  });
  await downloadReceipt(data.order, format);
}
$("download-receipt").onclick = () => manualCreated && getAdminReceipt(manualCreated.orderNo, manualCreated.phone, "pdf").catch(error => toast(error.message));
$("download-receipt-jpg").onclick = () => manualCreated && getAdminReceipt(manualCreated.orderNo, manualCreated.phone, "jpg").catch(error => toast(error.message));
$("mo-save").onclick = async () => {
  const name = $("mo-name").value.trim();
  const phone = $("mo-phone").value.replace(/[\s-]/g, "").replace(/^\+?88/, "");
  const location = $("mo-location").value.trim();
  const createPathao = $("mo-pathao").checked;
  if (name.length < 2) return toast("Enter the customer name.");
  if (!/^01[3-9]\d{8}$/.test(phone)) return toast("Enter a valid 11-digit phone number.");
  if (location.length < 3) return toast("Enter the customer location.");
  if (!manualItems.length) return toast("Add at least one product.");
  if (createPathao && !$("mo-city").value) return toast("Select the Pathao city.");
  if (createPathao && !$("mo-zone").value) return toast("Select the Pathao zone.");

  const button = $("mo-save");
  button.disabled = true; button.textContent = "Creating order…";
  try {
    const session = (await db.auth.getSession()).data.session;
    if (!session) throw new Error("Admin session expired. Log in again.");
    const result = await manualApi("/api/admin-manual-order", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + session.access_token },
      body: JSON.stringify({
        name, phone, location, createPathao,
        deliveryCharge: Number($("mo-delivery").value || 0),
        expectedCombo: manualCombo, discount: Number($("mo-discount").value || 0),
        city: $("mo-city").value, zone: $("mo-zone").value, area: $("mo-area").value,
        cityName: manualSelectedText($("mo-city")), zoneName: manualSelectedText($("mo-zone")), areaName: manualSelectedText($("mo-area")),
        items: manualItems.map(item => ({ id: item.id, size: item.size, qty: item.qty }))
      })
    });
    manualCreated = { orderNo: result.orderNo, phone };
    $("mo-order-no").textContent = result.orderNo;
    $("mo-result").classList.remove("hidden");
    $("mo-save").classList.add("hidden");
    toast("Messenger order created.", true);
    await Promise.all([loadOrders(), loadProducts()]);
  } catch (error) { toast(error.message); }
  finally { button.disabled = false; button.textContent = "Create order"; }
};

/* ================= ORDERS ================= */
async function addBack(items) {
  for (const it of items || []) {
    if (it.size) {
      const { data } = await db.from("product_sizes").select("stock").eq("product_id", it.id).eq("size", it.size).maybeSingle();
      if (data) await db.from("product_sizes").update({ stock: data.stock + it.qty }).eq("product_id", it.id).eq("size", it.size);
    } else {
      const { data } = await db.from("products").select("stock").eq("id", it.id).maybeSingle();
      if (data) await db.from("products").update({ stock: data.stock + it.qty }).eq("id", it.id);
    }
  }
}

let ordersCache = {};
async function loadOrders() {
  const { data, error } = await db.from("orders").select("*").order("created_at", { ascending: false }).limit(100);
  if (error) return ($("olist").innerHTML = `<p class="empty">Error loading orders</p>`);
  if (!data.length) return ($("olist").innerHTML = `<p class="empty">No orders yet.</p>`);

  ordersCache = {};
  data.forEach(o => { ordersCache[o.id] = o; });

  $("olist").innerHTML = data.map(o => `
    <div class="order ${o.status === "new" ? "new" : ""} ${o.status === "cancelled" ? "cancelled" : ""}">
      <div style="display:flex;justify-content:space-between">
        <b>${esc(o.customer_name)} ${o.order_source === "messenger" ? `<span class="chip">Messenger</span>` : ""}</b>
        <span class="muted">${new Date(o.created_at).toLocaleString()}</span>
      </div>
      <div class="muted">${esc(o.phone)}</div>
      <div class="muted">${esc([o.address, o.area, o.zone, o.city].filter(Boolean).join(", "))}</div>
      <div style="margin-top:8px">
        ${(o.items || []).map(i => `${esc(i.name)} ${i.size ? "(" + esc(i.size) + ")" : ""} x${i.qty}`).join("<br>")}
      </div>
      <div class="total-line">Subtotal ${money(o.subtotal)}${Number(o.discount_amount) ? " − " + (o.coupon_code ? "Coupon " + esc(o.coupon_code) : "Discount") + " " + money(o.discount_amount) : ""} + Delivery ${money(o.delivery_charge)}${Number(o.cod_fee) ? " + COD fee " + money(o.cod_fee) : ""} = ${money(o.total)}</div>
      <div class="muted">Delivery: ${esc(o.delivery_method === "self_delivery" ? "Self / nearby delivery" : "Pathao")} · Pathao: ${esc(o.pathao_consignment_id || "not created")} ${o.pathao_status ? "(" + esc(o.pathao_status) + ")" : ""}</div>
      <div style="margin-top:8px">
        <span class="muted">Status: ${esc(o.status)}</span>
        ${o.status === "new" ? `<button class="mini" data-oid="${o.id}" data-act="seen">Mark as seen</button>` : ""}
        ${o.status !== "cancelled" ? `<button class="mini danger" data-oid="${o.id}" data-act="cancel">Mark cancelled</button>` : ""}
        <button class="mini" data-receipt="${o.id}" data-phone="${esc(o.phone)}">PDF receipt</button>
      </div>
    </div>`).join("");
}
$("olist").onclick = async e => {
  const receiptButton = e.target.closest("button[data-receipt]");
  if (receiptButton) {
    try { await getAdminReceipt(receiptButton.dataset.receipt, receiptButton.dataset.phone, "pdf"); }
    catch (error) { toast(error.message); }
    return;
  }
  const b = e.target.closest("button[data-oid]");
  if (!b) return;
  const o = ordersCache[b.dataset.oid];
  if (!o) return;
  if (b.dataset.act === "seen") {
    await db.from("orders").update({ status: "seen" }).eq("id", o.id);
  }
  if (b.dataset.act === "cancel") {
    if (!confirm("Mark this order as cancelled? It will not be counted in sales. (Cancel the Pathao parcel separately.)")) return;
    const back = confirm("Put the items of this order back into stock?");
    const { error } = await db.from("orders").update({ status: "cancelled" }).eq("id", o.id);
    if (error) return toast("Update failed");
    if (back) await addBack(o.items);
    toast("Order cancelled", true);
  }
  loadOrders();
  if (b.dataset.act === "cancel") loadProducts();
};

/* ================= SALES ================= */
function dhakaMonth() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" }).slice(0, 7);
}
function dayLabel(d) {
  return new Date(d + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });
}
function monthLabel(m) {
  const [y, mm] = m.split("-").map(Number);
  return new Date(y, mm - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

function netProductSales(row) {
  // Order totals already account for discounts.
  return Math.round((Number(row.total || 0) - Number(row.delivery_total || 0) - Number(row.cod_total || 0)) * 100) / 100;
}

async function loadSales() {
  if (!$("s-month").value) $("s-month").value = dhakaMonth();
  const m = $("s-month").value;
  const [y, mm] = m.split("-").map(Number);
  const last = new Date(y, mm, 0).getDate();

  const d = await db.from("sales_daily").select("*")
    .gte("day", m + "-01").lte("day", m + "-" + pad2(last)).order("day", { ascending: false });
  if (d.error) {
    $("s-cards").innerHTML = "";
    $("s-daily").innerHTML = `<p class="empty">Could not load sales. Did you run the new SQL?</p>`;
    return;
  }
  const days = d.data || [];
  const sum = (k) => days.reduce((n, r) => n + Number(r[k] || 0), 0);
  const orders = sum("orders");
  const net = Math.round(days.reduce((n, row) => n + netProductSales(row), 0) * 100) / 100;

  $("s-cards").innerHTML = `
    <div class="stat"><span class="muted">Net product sales · ${esc(monthLabel(m))}</span><b>${money(net)}</b></div>
    <div class="stat"><span class="muted">Orders</span><b>${orders}</b></div>
    <div class="stat"><span class="muted">Average product sale</span><b>${orders ? money(Math.round(net * 100 / orders) / 100) : money(0)}</b></div>`;

  $("s-daily").innerHTML = days.length ? `
    <table class="tbl">
      <tr><th>Date</th><th class="r">Orders</th><th class="r">Net product sales</th></tr>
      ${days.map(r => `<tr><td>${esc(dayLabel(r.day))}</td><td class="r">${r.orders}</td><td class="r">${money(netProductSales(r))}</td></tr>`).join("")}
      <tr><th>Month total</th><th class="r">${orders}</th><th class="r">${money(net)}</th></tr>
    </table>` : `<p class="empty">No orders in this month.</p>`;

  const mo = await db.from("sales_monthly").select("*").order("month", { ascending: false }).limit(24);
  const rows = (mo.data || []);
  $("s-monthly").innerHTML = rows.length ? `
    <table class="tbl">
      <tr><th>Month</th><th class="r">Orders</th><th class="r">Net product sales</th></tr>
      ${rows.map(r => `<tr data-m="${esc(r.month)}"><td>${esc(monthLabel(r.month))}</td><td class="r">${r.orders}</td><td class="r">${money(netProductSales(r))}</td></tr>`).join("")}
    </table>` : `<p class="empty">No sales yet.</p>`;
}
$("s-month").onchange = loadSales;
$("s-monthly").onclick = e => {
  const tr = e.target.closest("tr[data-m]");
  if (!tr) return;
  $("s-month").value = tr.dataset.m;
  loadSales();
  window.scrollTo({ top: 0, behavior: "smooth" });
};

/* ================= SIZE CHARTS ================= */
let charts = [], chartRows = [], editingChart = null;

function chartName(id) {
  const c = charts.find(x => x.id === id);
  return c ? c.name : "";
}

async function loadChartsList() {
  const { data } = await db.from("size_charts").select("id,name,entries").order("name", { ascending: true });
  charts = data || [];
  ["f-chart", "bulk-chart"].forEach(id => {
    const el = $(id);
    const keep = el.value;
    el.innerHTML = `<option value="">${id === "f-chart" ? "No size chart" : "Choose a size chart"}</option>` +
      charts.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join("");
    el.value = charts.some(c => c.id === keep) ? keep : "";
  });
}

async function loadChartsTab() {
  await loadChartsList();
  const p = await db.from("products").select("size_chart_id").not("size_chart_id", "is", null).limit(5000);
  const counts = {};
  (p.data || []).forEach(r => { counts[r.size_chart_id] = (counts[r.size_chart_id] || 0) + 1; });
  $("cl-wrap").innerHTML = charts.length ? charts.map(c => `
    <div class="ocard">
      <b>${esc(c.name)}</b>
      <div class="muted">${(c.entries || []).map(e => esc(e.size)).join(", ") || "No sizes"}</div>
      <div class="muted">Used by ${counts[c.id] || 0} product(s)</div>
      <div style="margin-top:8px">
        <button class="mini" data-ca="edit" data-id="${c.id}">Edit</button>
        <button class="mini danger" data-ca="del" data-id="${c.id}">Delete</button>
      </div>
    </div>`).join("") : `<p class="empty">No size charts yet. Press + New size chart.</p>`;
}

function renderChartRows() {
  $("cm-rows").innerHTML = chartRows.map((r, i) => `
    <div class="chart-row">
      <input data-k="size" data-i="${i}" value="${esc(r.size)}" placeholder="M">
      <input data-k="height" data-i="${i}" value="${esc(r.height)}" placeholder="5'6&quot; - 5'9&quot;">
      <input data-k="chest" data-i="${i}" value="${esc(r.chest)}" placeholder="40 in">
      <button type="button" class="mini danger" data-rm="${i}">x</button>
    </div>`).join("");
}

function openChart(c) {
  editingChart = c ? c.id : null;
  $("cm-heading").textContent = c ? "Edit size chart" : "New size chart";
  $("cm-name").value = c ? c.name : "";
  chartRows = c && c.entries && c.entries.length
    ? c.entries.map(e => ({ size: e.size || "", height: e.height || "", chest: e.chest || "" }))
    : [{ size: "", height: "", chest: "" }];
  renderChartRows();
  $("cmodal").classList.remove("hidden");
}

$("c-new").onclick = () => openChart(null);
$("cm-cancel").onclick = () => $("cmodal").classList.add("hidden");
$("cm-add").onclick = () => { chartRows.push({ size: "", height: "", chest: "" }); renderChartRows(); };
$("cm-quick").onclick = () => {
  chartRows = chartRows.filter(r => r.size.trim() || r.height.trim() || r.chest.trim());
  ["S", "M", "L", "XL", "XXL"].forEach(s => { if (!chartRows.some(r => r.size.trim().toUpperCase() === s)) chartRows.push({ size: s, height: "", chest: "" }); });
  renderChartRows();
};
$("cm-rows").oninput = e => {
  const i = e.target.dataset.i, k = e.target.dataset.k;
  if (i !== undefined && k && chartRows[i]) chartRows[i][k] = e.target.value;
};
$("cm-rows").onclick = e => {
  const b = e.target.closest("button[data-rm]");
  if (!b) return;
  chartRows.splice(Number(b.dataset.rm), 1);
  if (!chartRows.length) chartRows.push({ size: "", height: "", chest: "" });
  renderChartRows();
};

$("cm-save").onclick = async () => {
  const name = $("cm-name").value.trim();
  if (!name) return toast("Enter the chart name");
  const entries = chartRows
    .map(r => ({ size: r.size.trim(), height: r.height.trim(), chest: r.chest.trim() }))
    .filter(r => r.size);
  if (!entries.length) return toast("Add at least one size");
  const btn = $("cm-save");
  btn.disabled = true;
  const res = editingChart
    ? await db.from("size_charts").update({ name, entries }).eq("id", editingChart)
    : await db.from("size_charts").insert({ name, entries });
  btn.disabled = false;
  if (res.error) return toast("Save failed: " + res.error.message);
  toast("Size chart saved", true);
  $("cmodal").classList.add("hidden");
  loadChartsTab();
  loadProducts();
};

$("cl-wrap").onclick = async e => {
  const b = e.target.closest("button[data-ca]");
  if (!b) return;
  const c = charts.find(x => x.id === b.dataset.id);
  if (!c) return;
  if (b.dataset.ca === "edit") openChart(c);
  if (b.dataset.ca === "del") {
    if (!confirm('Delete the size chart "' + c.name + '"? Products using it will have no chart.')) return;
    const { error } = await db.from("size_charts").delete().eq("id", c.id);
    if (error) return toast("Delete failed: " + error.message);
    toast("Size chart deleted", true);
    loadChartsTab();
    loadProducts();
  }
};

/* give (or take away) a size chart for the ticked products */
async function bulkChart(remove) {
  const ids = [...sel];
  const chartId = $("bulk-chart").value;
  if (!ids.length) return toast("Tick some products first");
  if (!remove && !chartId) return toast("Choose a size chart first");
  const msg = remove
    ? "Remove the size chart from " + ids.length + " product(s)?"
    : 'Give the chart "' + chartName(chartId) + '" to ' + ids.length + " product(s)?";
  if (!confirm(msg)) return;
  for (let i = 0; i < ids.length; i += 100) {
    const { error } = await db.from("products").update({ size_chart_id: remove ? null : chartId }).in("id", ids.slice(i, i + 100));
    if (error) return toast("Update failed: " + error.message);
  }
  toast(remove ? "Size chart removed" : "Size chart applied", true);
  loadProducts();
}
$("bc-apply").onclick = () => bulkChart(false);
$("bc-remove").onclick = () => bulkChart(true);

/* ================= OFFERS (many offers) ================= */
let offList = [], offProducts = [], offSel = new Set(), editingOffer = null;

function fmtDT(iso) {
  return new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
function toLocalInput(iso) {
  const d = new Date(iso);
  return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) + "T" + pad2(d.getHours()) + ":" + pad2(d.getMinutes());
}

async function loadOfferTab() {
  const c = await db.from("campaigns").select("*").order("ends_at", { ascending: false });
  if (c.error) {
    $("ol-wrap").innerHTML = `<p class="empty">Could not load offers. Did you run the new SQL? (${esc(c.error.message)})</p>`;
    return;
  }
  offList = c.data || [];
  const p = await db.from("products").select("offer_id").not("offer_id", "is", null).limit(5000);
  const counts = {};
  (p.data || []).forEach(r => { counts[r.offer_id] = (counts[r.offer_id] || 0) + 1; });

  $("ol-wrap").innerHTML = offList.length ? offList.map(o => {
    const ended = new Date(o.ends_at) <= new Date();
    const st = !o.is_active ? ["OFF", "st-off"] : ended ? ["ENDED", "st-end"] : ["LIVE", "st-live"];
    return `
      <div class="ocard">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:center">
          <b>${esc(o.title)}</b><span class="st ${st[1]}">${st[0]}</span>
        </div>
        <div class="muted">Ends: ${esc(fmtDT(o.ends_at))}</div>
        <div class="muted">${counts[o.id] || 0} product(s)</div>
        <div style="margin-top:8px">
          <button class="mini" data-oa="edit" data-id="${o.id}">Edit</button>
          <button class="mini danger" data-oa="del" data-id="${o.id}">Delete</button>
        </div>
      </div>`;
  }).join("") : `<p class="empty">No offers yet. Press + New offer.</p>`;
}

function renderOfferPicker() {
  const f = $("oc-search").value.trim().toLowerCase();
  const titleOf = {};
  offList.forEach(o => { titleOf[o.id] = o.title; });
  const list = offProducts.filter(p => !f || p.name.toLowerCase().includes(f));
  $("oc-list").innerHTML = list.length
    ? list.map(p => {
        const other = p.offer_id && p.offer_id !== editingOffer && titleOf[p.offer_id]
          ? ` <span class="muted">(now in "${esc(titleOf[p.offer_id])}")</span>` : "";
        return `<label><input type="checkbox" data-pid="${p.id}" ${offSel.has(p.id) ? "checked" : ""}> <span>${esc(p.name)}${other}</span></label>`;
      }).join("")
    : `<p class="muted" style="padding:10px 0">No products found.</p>`;
  $("oc-count").textContent = offSel.size;
}

async function openOffer(o) {
  editingOffer = o ? o.id : null;
  $("oc-heading").textContent = o ? "Edit offer" : "New offer";
  $("oc-active").checked = o ? !!o.is_active : true;
  $("oc-title").value = o ? o.title : "";
  $("oc-end").value = o ? toLocalInput(o.ends_at) : "";
  $("oc-search").value = "";
  $("omodal").classList.remove("hidden");
  $("oc-list").innerHTML = `<p class="muted" style="padding:10px 0">Loading products...</p>`;
  const { data } = await db.from("products").select("id,name,offer_id").order("created_at", { ascending: false }).limit(1000);
  offProducts = data || [];
  offSel = new Set(offProducts.filter(p => o && p.offer_id === o.id).map(p => p.id));
  renderOfferPicker();
}
$("o-new").onclick = () => openOffer(null);
$("oc-cancel").onclick = () => $("omodal").classList.add("hidden");
$("oc-search").oninput = renderOfferPicker;
$("oc-list").onchange = e => {
  const cb = e.target.closest("input[data-pid]");
  if (!cb) return;
  cb.checked ? offSel.add(cb.dataset.pid) : offSel.delete(cb.dataset.pid);
  $("oc-count").textContent = offSel.size;
};

$("ol-wrap").onclick = async e => {
  const b = e.target.closest("button[data-oa]");
  if (!b) return;
  const o = offList.find(x => x.id === b.dataset.id);
  if (!o) return;
  if (b.dataset.oa === "edit") openOffer(o);
  if (b.dataset.oa === "del") {
    if (!confirm('Delete the offer "' + o.title + '"? The products stay, only the offer is removed.')) return;
    const { error } = await db.from("campaigns").delete().eq("id", o.id);
    if (error) return toast("Delete failed: " + error.message);
    toast("Offer deleted", true);
    loadOfferTab();
    loadProducts();
  }
};

$("oc-save").onclick = async () => {
  const active = $("oc-active").checked;
  const title = $("oc-title").value.trim();
  const endv = $("oc-end").value;
  if (!title) return toast("Enter the offer title");
  if (!endv) return toast("Set the end date and time");
  const ends = new Date(endv).toISOString();
  if (active && new Date(ends) <= new Date()) return toast("The end time must be in the future");
  if (active && !offSel.size) return toast("Select at least one product");

  const btn = $("oc-save");
  btn.disabled = true; btn.textContent = "Saving...";
  try {
    let cid = editingOffer;
    if (cid) {
      const r1 = await db.from("campaigns").update({ title, is_active: active, ends_at: ends }).eq("id", cid);
      if (r1.error) throw r1.error;
      const r2 = await db.from("products").update({ offer_id: null }).eq("offer_id", cid);
      if (r2.error) throw r2.error;
    } else {
      const r1 = await db.from("campaigns").insert({ title, is_active: active, ends_at: ends }).select("id").single();
      if (r1.error) throw r1.error;
      cid = r1.data.id;
    }
    const ids = [...offSel];
    for (let i = 0; i < ids.length; i += 100) {
      const r3 = await db.from("products").update({ offer_id: cid }).in("id", ids.slice(i, i + 100));
      if (r3.error) throw r3.error;
    }
    toast("Offer saved", true);
    $("omodal").classList.add("hidden");
    loadOfferTab();
    loadProducts();
  } catch (err) {
    toast("Save failed: " + (err.message || "error"));
  }
  btn.disabled = false; btn.textContent = "Save offer";
};

/* ================= BANNER (home page top pictures) ================= */
let bannersCache = [];

async function loadBannerSettings() {
  const { data } = await db.from("settings").select("*").in("key", ["banner_width", "banner_ratio"]);
  (data || []).forEach(r => {
    if (r.key === "banner_width") $("b-width").value = r.value;
    if (r.key === "banner_ratio") $("b-ratio").value = r.value;
  });
  $("b-width-val").textContent = $("b-width").value + " px";
}
$("b-width").oninput = () => { $("b-width-val").textContent = $("b-width").value + " px"; };
$("b-size-save").onclick = async () => {
  const { error } = await db.from("settings").upsert([
    { key: "banner_width", value: String($("b-width").value) },
    { key: "banner_ratio", value: $("b-ratio").value }
  ]);
  error ? toast("Save failed: " + error.message) : toast("Banner size saved", true);
};

async function loadBanners() {
  loadBannerSettings();
  const { data, error } = await db.from("banners").select("*").order("position", { ascending: true });
  if (error) {
    $("b-list").innerHTML = `<p class="empty">Could not load banners. Did you run the new SQL? (${esc(error.message)})</p>`;
    return;
  }
  bannersCache = data || [];
  $("b-list").innerHTML = bannersCache.length ? bannersCache.map((b, i) => `
    <div class="bitem">
      <img src="${esc(b.url)}" alt="" loading="lazy">
      <div>
        <div class="muted">Picture ${i + 1} of ${bannersCache.length}</div>
        <div>
          <button class="mini" data-ba="left" data-i="${i}" ${i === 0 ? "disabled" : ""}>&larr; Earlier</button>
          <button class="mini" data-ba="right" data-i="${i}" ${i === bannersCache.length - 1 ? "disabled" : ""}>Later &rarr;</button>
          <button class="mini danger" data-ba="del" data-i="${i}">Remove</button>
        </div>
      </div>
    </div>`).join("")
    : `<p class="empty">No picture uploaded. The home page shows the old poster.jpg until you add one.</p>`;
}

$("b-files").onchange = async e => {
  const files = Array.from(e.target.files);
  e.target.value = "";
  if (!files.length) return;
  $("b-status").textContent = "Uploading " + files.length + " picture(s)...";
  try {
    let pos = bannersCache.reduce((m, b) => Math.max(m, b.position), -1) + 1;
    for (let i = 0; i < files.length; i++) {
      const blob = await shrinkTo(files[i], 1600, 0.8, 250000);
      const path = "banners/" + Date.now() + "-" + i + ".webp";
      const up = await db.storage.from("product-images").upload(path, blob, { contentType: "image/webp", cacheControl: "31536000" });
      if (up.error) throw up.error;
      const url = db.storage.from("product-images").getPublicUrl(path).data.publicUrl;
      const ins = await db.from("banners").insert({ url, position: pos++ });
      if (ins.error) throw ins.error;
    }
    toast("Picture(s) added", true);
  } catch (err) {
    toast("Upload failed: " + (err.message || "error"));
  }
  $("b-status").textContent = "";
  loadBanners();
};

$("b-list").onclick = async e => {
  const b = e.target.closest("button[data-ba]");
  if (!b || b.disabled) return;
  const i = Number(b.dataset.i);
  if (b.dataset.ba === "del") {
    if (!confirm("Remove this picture?")) return;
    const row = bannersCache[i];
    const { error } = await db.from("banners").delete().eq("id", row.id);
    if (error) return toast("Remove failed: " + error.message);
    await removeFiles([row.url]);
    toast("Removed", true);
    return loadBanners();
  }
  const j = b.dataset.ba === "left" ? i - 1 : i + 1;
  if (j < 0 || j >= bannersCache.length) return;
  const arr = bannersCache.slice();
  [arr[i], arr[j]] = [arr[j], arr[i]];
  await Promise.all(arr.map((r, idx) => db.from("banners").update({ position: idx }).eq("id", r.id)));
  loadBanners();
};

/* ================= COUPONS ================= */
let couponRows = [], couponEditingId = null;
async function loadCoupons() {
  const { data, error } = await db.from('coupons').select('*').order('created_at', { ascending: false });
  if (error) { $('coupon-list').textContent = 'Could not load coupons. Please try again.'; return; }
  couponRows = data;
  $('coupon-list').innerHTML = data.length ? data.map(c => `<div class="row"><div><b>${esc(c.code)}</b><div class="muted">${money(c.discount_amount)} off · ${c.product_ids.length} product(s) · ${c.is_active ? 'Active' : 'Inactive'}</div></div><div class="btns"><button class="mini" data-coupon-edit="${c.id}">Edit</button></div></div>`).join('') : '<p class="empty">No coupons yet. Add your first coupon.</p>';
}
async function editCoupon(coupon = null) {
  const { data, error } = await db.from('products').select('id,name').order('name');
  if (error) return toast('Could not load products. Try again.');
  couponEditingId = coupon?.id || null;
  $('coupon-heading').textContent = coupon ? 'Edit coupon' : 'New coupon';
  $('cp-code').value = coupon?.code || '';
  $('cp-amount').value = coupon?.discount_amount || '';
  $('cp-active').checked = coupon ? coupon.is_active : true;
  const selected = new Set(coupon?.product_ids || []);
  $('cp-products').innerHTML = data.map(p => `<label class="check"><input type="checkbox" value="${p.id}" ${selected.has(p.id) ? 'checked' : ''}> ${esc(p.name)}</label>`).join('');
  syncCouponSelection();
  $('coupon-editor').classList.remove('hidden');
}
function syncCouponSelection() {
  const boxes = [...$('cp-products').querySelectorAll('input[type="checkbox"]')];
  const count = boxes.filter(box => box.checked).length;
  const all = $('cp-select-all');
  all.checked = boxes.length > 0 && count === boxes.length;
  all.indeterminate = count > 0 && count < boxes.length;
  all.disabled = boxes.length === 0;
}
$('cp-select-all').onchange = () => {
  $('cp-products').querySelectorAll('input[type="checkbox"]').forEach(box => {
    box.checked = $('cp-select-all').checked;
  });
  syncCouponSelection();
};
$('cp-products').onchange = syncCouponSelection;
$('coupon-new').onclick = () => editCoupon();
$('coupon-list').onclick = e => {
  const button = e.target.closest('[data-coupon-edit]');
  if (button) editCoupon(couponRows.find(c => c.id === button.dataset.couponEdit));
};
$('cp-cancel').onclick = () => $('coupon-editor').classList.add('hidden');
$('cp-save').onclick = async () => {
  const code = $('cp-code').value.trim().toUpperCase();
  const amount = Number($('cp-amount').value);
  const product_ids = [...$('cp-products').querySelectorAll('input:checked')].map(input => input.value);
  if (!/^[A-Z0-9_-]{3,40}$/.test(code)) return toast('Use 3–40 letters, numbers, hyphens or underscores for the code.');
  if (!Number.isFinite(amount) || amount <= 0 || amount > 999999) return toast('Enter a valid discount amount.');
  if (!product_ids.length) return toast('Select at least one product.');
  const button = $('cp-save');
  button.disabled = true;
  try {
    const row = { code, discount_amount: Math.round(amount * 100) / 100, product_ids, is_active: $('cp-active').checked };
    const result = couponEditingId ? await db.from('coupons').update(row).eq('id', couponEditingId).select('id').single() : await db.from('coupons').insert(row).select('id').single();
    if (result.error) throw result.error;
    $('coupon-editor').classList.add('hidden');
    toast('Coupon saved', true);
    await loadCoupons();
  } catch (e) { toast(e.code === '23505' ? 'This coupon code already exists.' : 'Could not save coupon: ' + e.message); }
  finally { button.disabled = false; }
};

init();
