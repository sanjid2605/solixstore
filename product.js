let comboTools, comboRule;
async function prepareOffer() {
  try {
    comboTools = await import("./combo.js");
    comboRule = await comboTools.readCombo(db);
  } catch { comboRule = null; }
}
const pid = new URLSearchParams(location.search).get("id");
const root = document.getElementById("product");
const similarBox = document.getElementById("similar");
const SIZES = ["S", "M", "L", "XL", "XXL"];
const SIZE_NAMES = { S: "Small", M: "Medium", L: "Large", XL: "X-Large", XXL: "2X-Large" };

let P = null;
let images = [];
let stockBySize = {};
let selectedSize = null;
let chart = null;

function totalStock() {
  return P.has_sizes
    ? SIZES.reduce((n, s) => n + (stockBySize[s] || 0), 0)
    : Number(P.stock);
}
function isOut() { return P.is_stock_out || totalStock() <= 0; }
function availableNow() { return P.has_sizes ? (stockBySize[selectedSize] || 0) : Number(P.stock); }

async function load() {
  if (!pid) { root.innerHTML = `<p class="empty">Product not found.</p>`; return; }

  const [p, im, sz] = await Promise.all([
    db.from("products").select("*").eq("id", pid).single(),
    db.from("product_images").select("url,position").eq("product_id", pid).order("position"),
    db.from("product_sizes").select("size,stock").eq("product_id", pid)
  ]);

  if (p.error || !p.data) { root.innerHTML = `<p class="empty">Product not found.</p>`; return; }
  P = p.data;
  images = (im.data || []).map(i => i.url);
  (sz.data || []).forEach(r => { stockBySize[r.size] = r.stock; });
  document.title = P.name + " | SOLIX";
  if (P.size_chart_id && P.has_sizes) {
    const c = await db.from("size_charts").select("name,entries").eq("id", P.size_chart_id).maybeSingle();
    if (c.data && Array.isArray(c.data.entries) && c.data.entries.length) chart = c.data;
  }
  render();
  track("view_item", { value: P.price, items: [{ id: P.id, name: P.name, price: Number(P.price), qty: 1 }] });
  loadSimilar();
}

function render() {
  const out = isOut();
  const old = P.original_price && Number(P.original_price) > Number(P.price)
    ? `<span class="old">${money(P.original_price)}</span>` : "";

  const thumbs = images.length > 1
    ? `<div class="thumbs">${images.map((u, i) =>
        `<button type="button" class="${i === 0 ? "active" : ""}" data-i="${i}"><img src="${esc(u)}" alt="" loading="lazy"></button>`
      ).join("")}</div>` : "";

  const sizeBlock = P.has_sizes ? `
    <div class="label label-row"><span>Select size</span>${chart ? `<button type="button" class="sc-link" id="sc-open">Size chart</button>` : ""}</div>
    <div class="sizes">
      ${SIZES.map(s => {
        const st = stockBySize[s] || 0;
        const dis = out || st <= 0;
        return `<button type="button" class="size" data-size="${s}" ${dis ? "disabled" : ""}>
          ${s}<small>${SIZE_NAMES[s]}</small><small>${st > 0 && !out ? st + " left" : "Out of stock"}</small>
        </button>`;
      }).join("")}
    </div>` : "";

  root.innerHTML = `
    <div class="gallery">
      <div class="main-img">${images[0] ? `<img id="main-img" src="${esc(images[0])}" alt="${esc(P.name)}">` : ""}</div>
      ${thumbs}
    </div>
    <div class="info">
      <h1>${esc(P.name)}</h1>
      <div class="price">${money(P.price)}${old}</div>${comboTools?.badge(comboRule,P) || ""}
      ${sizeBlock}
      <div class="total-stock">${out ? `<span class="stock-out-text">Stock Out</span>` : `Total Stock: ${totalStock()}`}</div>
      <div class="actions">
        <button class="btn btn-ghost" id="add" ${out ? "disabled" : ""}>Add to Cart</button>
        <button class="btn btn-primary" id="buy" ${out ? "disabled" : ""}>Buy Now</button>
      </div>
    </div>`;

  root.querySelectorAll(".thumbs button").forEach(b => {
    b.onclick = () => {
      document.getElementById("main-img").src = images[b.dataset.i];
      root.querySelectorAll(".thumbs button").forEach(x => x.classList.remove("active"));
      b.classList.add("active");
    };
  });

  root.querySelectorAll(".size").forEach(b => {
    b.onclick = () => {
      selectedSize = b.dataset.size;
      root.querySelectorAll(".size").forEach(x => x.classList.remove("selected"));
      b.classList.add("selected");
    };
  });

  const scBtn = document.getElementById("sc-open");
  if (scBtn) scBtn.onclick = openChart;

  document.getElementById("add").onclick = () => { if (addToCart()) showToast("Added to cart", true); };
  document.getElementById("buy").onclick = buyNow;
}

/* ---------- size chart pop-up ---------- */
function openChart() {
  if (!chart) return;
  const cols = [["size", "Size"], ["height", "Height"], ["chest", "Chest"]]
    .filter(([k]) => k === "size" || chart.entries.some(e => String(e[k] || "").trim()));
  const el = document.createElement("div");
  el.className = "sc-bg";
  el.innerHTML = `
    <div class="sc-box" role="dialog" aria-label="Size chart">
      <div class="sc-head"><b>${esc(chart.name)}</b><button type="button" class="sc-x" aria-label="Close">&times;</button></div>
      <div class="sc-scroll">
        <table class="sc-tbl">
          <tr>${cols.map(([, l]) => `<th>${l}</th>`).join("")}</tr>
          ${chart.entries.map(e => `<tr>${cols.map(([k]) => `<td>${esc(e[k] || "")}</td>`).join("")}</tr>`).join("")}
        </table>
      </div>
    </div>`;
  el.addEventListener("click", ev => { if (ev.target === el || ev.target.closest(".sc-x")) el.remove(); });
  document.body.appendChild(el);
}

/* ---------- similar products ---------- */
function simCard(p) {
  const out = p.is_stock_out || Number(p.total_stock) <= 0;
  const old = p.original_price && Number(p.original_price) > Number(p.price)
    ? `<span class="old">${money(p.original_price)}</span>` : "";
  return `
    <a class="card ${out ? "is-out" : ""}" href="product.html?id=${p.id}">
      <div class="img-wrap">${p.image_url ? `<img src="${esc(p.image_url)}" alt="${esc(p.name)}" loading="lazy" decoding="async">` : ""}</div>
      ${out ? `<span class="badge-out">Stock Out</span>` : ""}
      <div class="card-body">
        <div class="card-name">${esc(p.name)}</div>
        <div class="card-price">${money(p.price)}${old}</div>${comboTools?.badge(comboRule,p) || ""}
      </div>
    </a>`;
}

async function loadSimilar() {
  try {
    const word = (P.name || "").split(/\s+/).find(w => w.length > 2) || "";
    let items = [];
    if (word) {
      const r = await db.from("product_list").select("*")
        .ilike("name", "%" + word.replace(/[%_\\]/g, "") + "%").neq("id", P.id)
        .order("created_at", { ascending: false }).limit(10);
      items = r.data || [];
    }
    if (items.length < 8) {
      const have = new Set(items.map(x => x.id));
      have.add(P.id);
      const r2 = await db.from("product_list").select("*").neq("id", P.id)
        .order("created_at", { ascending: false }).limit(16);
      (r2.data || []).forEach(x => {
        if (items.length < 10 && !have.has(x.id)) { items.push(x); have.add(x.id); }
      });
    }
    if (!items.length) return;
    similarBox.innerHTML = `<h2 class="sec-title">Similar Products</h2><div class="sec-row">${items.map(simCard).join("")}</div>`;
    similarBox.classList.remove("hidden");
  } catch (e) {}
}

function sizeOk() {
  if (P.has_sizes && !selectedSize) { showToast("Select the size please"); return false; }
  return true;
}

function cartLine(items) {
  const size = P.has_sizes ? selectedSize : "";
  return { size, line: items.find(i => i.id === P.id && i.size === size) };
}

function addToCart() {
  if (!sizeOk()) return false;
  const items = Cart.get();
  const { size, line } = cartLine(items);
  const max = availableNow();
  const have = line ? line.qty : 0;
  if (max <= 0) { showToast("Out of stock"); return false; }
  if (have + 1 > max) { showToast("Only " + max + " available for this size"); return false; }
  if (line) line.qty++;
  else items.push({ id: P.id, name: P.name, image: images[0] || "", size, qty: 1, price: Number(P.price) });
  Cart.save(items);
  track("add_to_cart", { value: P.price, items: [{ id: P.id, name: P.name, price: Number(P.price), qty: 1 }] });
  return true;
}

function buyNow() {
  if (!sizeOk()) return;
  const { line } = cartLine(Cart.get());
  if (line || addToCart()) location.href = "cart.html";
}

prepareOffer().then(() => {
load();
});
