let comboTools, comboRule;
async function prepareOffer() {
  try {
    comboTools = await import("./combo.js?v=auto11");
    comboRule = await comboTools.readCombo(db);
  } catch { comboRule = null; }
}
const root = document.getElementById("cart");
let items = [];

async function loadCart() {
  items = Cart.get();
  if (!items.length) return render();

  const ids = [...new Set(items.map(i => i.id))];
  const [pr, sz] = await Promise.all([
    db.from("products").select("id,name,price,stock,has_sizes,is_stock_out").in("id", ids),
    db.from("product_sizes").select("product_id,size,stock").in("product_id", ids)
  ]);

  if(pr.error||sz.error){root.innerHTML='<p class="empty">Could not verify stock. <a href="/cart">Retry</a></p>';return;}
  const prod = {};
  (pr.data || []).forEach(p => { prod[p.id] = p; });
  const sizeStock = {};
  (sz.data || []).forEach(r => { sizeStock[r.product_id + "|" + r.size] = r.stock; });

  const before = items.length;
  items = items.map(i => {
    const p = prod[i.id];
    if (!p) return null;
    const max = p.is_stock_out ? 0 : Math.min(20,p.has_sizes ? (sizeStock[i.id + "|" + i.size] || 0) : p.stock);
    if (max <= 0) return null;
    return { ...i, name: p.name, price: Number(p.price), max, qty: Math.min(i.qty, max) };
  }).filter(Boolean);

  if (items.length < before) showToast("Some items are out of stock and were removed");
  Cart.save(items);
  render();
}

function render() {
  if (!items.length) {
    root.innerHTML = `<p class="empty">Your cart is empty.<br><br><a class="btn btn-primary" style="display:inline-block;padding:12px 24px" href="index.html">Shop now</a></p>`;
    return;
  }
  const total = items.reduce((n, i) => n + i.price * i.qty, 0);

  if(!comboTools||!comboRule){root.innerHTML='<p class="empty">Could not check offers. <a href="/cart">Retry</a></p>';return;}
  const {discount,groups,rows,progress}=comboTools.cartPricing(comboRule,items);
  function labels(row){
    return row.groups.map(({group:g,qty})=>`<span class="deal-label">Combo #${g.number} · ${qty} × −${money(g.off)}</span>`).join("")+
      (row.remaining?`<span class="plain-label">Regular price × ${row.remaining}</span>`:"");
  }
  root.innerHTML = items.map((i, idx) => `
    <div class="cart-item">
      ${i.image ? `<img src="${esc(i.image)}" alt="">` : `<div></div>`}
      <div>
        <div style="font-weight:600">${esc(i.name)}</div>
        <div style="color:var(--muted);font-size:.85rem">${i.size ? "Size: " + esc(i.size) : ""}</div>
        <div class="cart-labels">${labels(rows[idx])}</div>
        <div class="qty">
          <button data-act="minus" data-i="${idx}">−</button>
          <span>${i.qty}</span>
          <button data-act="plus" data-i="${idx}" ${i.qty >= Math.min(i.max,20) ? "disabled" : ""}>+</button>
        </div>
      </div>
      <div style="text-align:right">
        <div style="font-weight:700">${money(i.price * i.qty)}</div>
        <button class="remove" data-act="remove" data-i="${idx}">Remove</button>
      </div>
    </div>`).join("") + `
    ${progress?`<div class="combo-progress">${discount&&progress.next===2?"Every eligible pair receives the automatic combo discount.": "Add "+progress.next+" more eligible item"+(progress.next===1?"":"s")+" to "+(discount?"unlock another pair":"unlock your combo discount")+"."} <a href="/" style="text-decoration:underline">Continue shopping</a></div>`:""}
    <div class="cart-total"><span>Subtotal</span><span>${money(total)}</span></div>
    ${discount ? `<div class="discount-list">${groups.map(g=>`<div><span>Combo #${g.number} · ${esc(g.name)} · ${g.pairs} pair${g.pairs>1?"s":""}</span><strong>−${money(2*g.pairs*g.off)}</strong></div>`).join("")}</div>
    <div class="cart-total"><span>Total discount</span><span>−${money(discount)}</span></div>
    <div class="cart-total"><span>After discount</span><span>${money(total-discount)}</span></div>` : ""}
    <a class="btn btn-primary" style="display:block;text-align:center" href="checkout.html">Checkout</a><a class="keep-shopping" href="/">Continue shopping</a>`;

  root.querySelectorAll("button[data-act]").forEach(b => {
    b.onclick = () => {
      const i = Number(b.dataset.i);
      if (b.dataset.act === "plus" && items[i].qty < Math.min(items[i].max,20)) items[i].qty++;
      if (b.dataset.act === "minus") items[i].qty--;
      if (b.dataset.act === "remove" || items[i].qty <= 0) items.splice(i, 1);
      Cart.save(items);
      render();
    };
  });
}

prepareOffer().then(() => {
loadCart();
});
