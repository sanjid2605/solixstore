let comboTools, comboRule, pricing;
async function prepareOffer() {
  try {
    comboTools = await import("./combo.js?v=basket9");
    comboRule = await comboTools.readCombo(db);
  } catch { comboRule = null; }
}
const root = document.getElementById("checkout");
const offerId = new URLSearchParams(location.search).get("combo");
let items = offerId ? JSON.parse(sessionStorage.getItem("pair:"+offerId) || "[]") : Cart.get();
let charge = null;
let codPct = 0;
let appliedCoupon = null;

if (offerId && !items.length) location.replace("/combo?id="+encodeURIComponent(offerId));
if (!items.length) {
  root.innerHTML = `<p class="empty">Your cart is empty.<br><br><a class="btn btn-primary" style="display:inline-block;padding:12px 24px" href="index.html">Shop now</a></p>`;
} else {
prepareOffer().then(() => {
  if(!comboTools||!comboRule){root.innerHTML='<p class="empty">Could not check offers. <a href="/cart">Return to cart</a></p>';return;}
  pricing=comboTools.cartPricing(comboRule,items,offerId);
  const discount=pricing.discount;
  if (offerId && (!discount || discount !== Number(sessionStorage.getItem("saving:"+offerId)))) {
    location.replace("/combo?id="+encodeURIComponent(offerId));
    return;
  }
  if (discount) appliedCoupon = {subtotal:subtotal(),discount,combo:true};
  init();
  if (discount) {
    const box = document.querySelector(".coupon-box");
    for (const child of box.children) child.style.display = "none";
    $("coupon-code").disabled = true;
    const note = document.createElement("strong");
    note.textContent = "Combo applied · You save " + money(discount) + ". Coupons cannot be combined.";
    box.append(note);
    $("discount-line").firstElementChild.textContent = "Combo discount";
  }
});
}

function subtotal() { return items.reduce((n, i) => n + i.price * i.qty, 0); }
function $(id) { return document.getElementById(id); }

async function api(url, opts) {
  const r = await fetch(url, opts);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Something went wrong");
  return j;
}

function fill(sel, list, placeholder) {
  sel.innerHTML = `<option value="">${placeholder}</option>` +
    list.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join("");
  sel.disabled = !list.length;
}

function selText(sel) {
  return sel.value ? sel.options[sel.selectedIndex].text : "";
}

/* same formula as the server: Pathao's COD percentage is covered by the total,
   and the customer simply sees one delivery charge (delivery + COD fee) */
function figures() {
  const sub = appliedCoupon ? appliedCoupon.subtotal : subtotal();
  const discount = appliedCoupon?.discount || 0;
  if (charge === null) return { sub, del: null, total: sub - discount };
  const base = sub - discount + charge;
  const total = codPct > 0 ? Math.ceil(base / (1 - codPct)) : Math.round(base);
  return { sub, del: Math.round((total - sub + discount) * 100) / 100, total };
}

function renderTotals() {
  const f = figures();
  $("t-discount").textContent = "−" + money(appliedCoupon?.discount || 0);
  $("discount-line").hidden = !appliedCoupon;
  $("t-sub").textContent = money(f.sub);
  $("t-del").textContent = f.del === null ? "Select city and zone" : money(f.del);
  $("t-total").textContent = money(f.total);
}

function init() {
  root.innerHTML = `
    <div class="field"><label>Full name</label><input id="c-name" autocomplete="name"></div>
    <div class="field"><label>Mobile number</label><input id="c-phone" type="tel" inputmode="numeric" placeholder="01XXXXXXXXX" autocomplete="tel"></div>
    <div class="field"><label>City</label><select id="c-city" disabled><option value="">Loading...</option></select></div>
    <div class="field"><label>Zone</label><select id="c-zone" disabled><option value="">Select zone</option></select></div>
    <div class="field"><label>Area (optional)</label><select id="c-area" disabled><option value="">Select area</option></select></div>
    <div class="field"><label>Full address (house, road, landmark)</label><textarea id="c-address" rows="3"></textarea></div>

    <div class="box coupon-box">
      <label for="coupon-code"><b>Have a coupon?</b></label>
      <div class="coupon-controls"><input id="coupon-code" maxlength="40" placeholder="Enter coupon code" autocomplete="off" autocapitalize="characters"><button type="button" class="btn btn-primary" id="coupon-apply">Apply</button><button type="button" class="btn" id="coupon-remove" hidden>Remove</button></div>
      <p id="coupon-status" role="status" aria-live="polite">Discount applies once to eligible products. Delivery is charged separately.</p>
    </div>
    <div class="box">
      ${items.map((i,k) => `<div class="line"><span>${esc(i.name)}${i.size ? " (" + esc(i.size) + ")" : ""} x${i.qty}${pricing.rows[k].groups.map(p=>`<small style="display:block;color:var(--accent)">Combo #${p.group.number} × ${p.qty} · −${money(p.qty*p.group.off)}</small>`).join("")}</span><span>${money(i.price * i.qty)}</span></div>`).join("")}
      <div class="line" style="border-top:1px solid var(--line);padding-top:8px"><span>Subtotal</span><span id="t-sub"></span></div>
      <div class="line" id="discount-line" hidden><span>Coupon discount</span><span id="t-discount"></span></div>
      <div class="line"><span>Delivery charge</span><span id="t-del"></span></div>
      <div class="line grand"><span>Total</span><span id="t-total"></span></div>
      <div class="muted" style="color:var(--muted);font-size:.85rem;margin-top:8px">Payment: Cash on Delivery</div>
      ${C.MESSENGER_URL ? `<a class="msg-pay" href="${esc(C.MESSENGER_URL)}" target="_blank" rel="noopener"><span class="social-icon" style="margin:0;width:34px;height:34px;flex:0 0 34px">${ICON_MSG}</span><span><b>বিকাশে পেমেন্ট করতে চান?</b><br>আগে আমাদের Messenger-এ মেসেজ দিন</span></a>` : ""}
    </div>

    <p style="margin-top:16px;font-size:.9rem">অর্ডার করার আগে আমাদের <a href="terms.html" target="_blank" rel="noopener" style="text-decoration:underline">Terms &amp; Conditions</a> পড়ুন।</p>
    <button class="btn btn-primary" id="place" style="width:100%;margin-top:16px">Place Order</button>`;

  renderTotals();
  if (!["solixbd.me","www.solixbd.me","solixstore.pages.dev"].includes(location.hostname)) {
    const button=$("place");button.disabled=true;button.textContent="Preview only — orders disabled";
    return;
  }
  track("begin_checkout", { value: subtotal(), items: items.map(i => ({ id: i.id, name: i.name, price: i.price, qty: i.qty })) });

  $("coupon-remove").onclick = () => {
    appliedCoupon = null;
    $("coupon-code").disabled = false;
    $("coupon-apply").hidden = false;
    $("coupon-remove").hidden = true;
    $("coupon-status").textContent = "Coupon removed.";
    renderTotals();
  };
  $("coupon-apply").onclick = async () => {
    const button = $("coupon-apply");
    button.disabled = true;
    $("place").disabled = true;
    try {
      appliedCoupon = await api("/api/coupon", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: $("coupon-code").value, items: items.map(i => ({ id: i.id, qty: i.qty })) }) });
      $("coupon-code").value = appliedCoupon.code;
      $("coupon-code").disabled = true;
      button.hidden = true;
      $("coupon-remove").hidden = false;
      $("coupon-status").textContent = "Coupon applied. You save " + money(appliedCoupon.discount) + ".";
      renderTotals();
    } catch (e) { $("coupon-status").textContent = e.message; }
    finally { button.disabled = false; $("place").disabled = false; }
  };
  $("coupon-code").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); $("coupon-apply").click(); } };
  const city = $("c-city"), zone = $("c-zone"), area = $("c-area");

  api("/api/locations?type=cities").then(d => fill(city, d.items, "Select city"))
    .catch(() => showToast("Could not load cities. Refresh the page."));

  city.onchange = async () => {
    charge = null; codPct = 0; renderTotals();
    fill(zone, [], "Select zone"); fill(area, [], "Select area");
    if (!city.value) return;
    zone.innerHTML = `<option value="">Loading...</option>`;
    try {
      const d = await api("/api/locations?type=zones&city=" + city.value);
      fill(zone, d.items, "Select zone");
    } catch (e) { showToast(e.message); }
  };

  zone.onchange = async () => {
    charge = null; codPct = 0; renderTotals();
    fill(area, [], "Select area");
    if (!zone.value) return;
    try {
      const [a, c] = await Promise.all([
        api("/api/locations?type=areas&zone=" + zone.value),
        api("/api/delivery-charge", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ city: city.value, zone: zone.value, items: items.map(i => ({ id: i.id, qty: i.qty })) }) })
      ]);
      fill(area, a.items, "Select area");
      charge = c.charge; codPct = Number(c.cod_pct) || 0; renderTotals();
    } catch (e) { showToast(e.message); }
  };

  $("place").onclick = async () => {
    const name = $("c-name").value.trim();
    const phone = $("c-phone").value.replace(/[\s-]/g, "").replace(/^\+?88/, "");
    const address = $("c-address").value.trim();

    if (name.length < 2) return showToast("Enter your name");
    if (!/^01[3-9]\d{8}$/.test(phone)) return showToast("Enter a valid 11-digit mobile number");
    if (!city.value) return showToast("Select your city");
    if (!zone.value) return showToast("Select your zone");
    if (address.length < 10) return showToast("Enter your full address");

    const btn = $("place");
    btn.disabled = true; btn.textContent = "Placing order...";
    $("coupon-apply").disabled = true; $("coupon-remove").disabled = true;
    try {
      const res = await api("/api/place-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name, phone, address,
          offerId: offerId, expectedCombo: appliedCoupon?.combo ? appliedCoupon.discount : 0, expectedSubtotal: subtotal(),
          couponCode: appliedCoupon?.code || "", expectedDiscount: appliedCoupon?.discount || 0,
          city: city.value, zone: zone.value, area: area.value,
          cityName: selText(city), zoneName: selText(zone), areaName: selText(area),
          items: items.map(i => ({ id: i.id, size: i.size || "", qty: i.qty }))
        })
      });
      if (offerId) sessionStorage.removeItem("pair:"+offerId);
      else localStorage.removeItem(Cart.key);
      track("purchase", { value: res.total, items: items.map(i => ({ id: i.id, name: i.name, price: i.price, qty: i.qty })) });
      updateCartCount();
      root.innerHTML = `
        <div class="done">
          <h2>Order placed!</h2>
          <p style="margin:10px 0">Order no: <b>${esc(res.orderNo)}</b></p>
          <p>Total to pay on delivery: <b>${money(res.total)}</b></p>
          <p style="color:var(--muted);margin-top:8px">We will contact you on ${esc(phone)} soon.</p>
          <p role="note" style="background:#fff3cd;color:#664d03;border:2px solid #e9b949;border-radius:12px;padding:16px;margin-top:20px;font-weight:700" lang="bn">অভিযোগ যাচাইয়ের জন্য রিসিপ্ট দিন। রিসিপ্ট না থাকলে Order ID ও ফোন নম্বর দিয়ে Check Order থেকে সংগ্রহ করুন অথবা আমাদের সহায়তা নিন।</p>
          <button type="button" class="btn btn-primary" id="download-receipt" style="margin-top:16px;padding:12px 24px">Download PDF</button>
          <button type="button" class="btn btn-primary" id="download-receipt-jpg" style="margin-top:16px;padding:12px 24px">Download Image (JPG)</button>
          <p id="receipt-status" role="status" style="margin-top:8px;font-size:.85rem">Choose PDF or image to save your receipt.</p>
          <a class="btn btn-primary" style="display:inline-block;margin-top:20px;padding:12px 24px" href="index.html">Continue shopping</a>
        </div>`;
      const receipt = { ...res, name, phone, address, city: selText(city), zone: selText(zone), area: selText(area), date: new Date().toISOString(), items: items.map(i => ({ ...i })) };
      $("download-receipt").onclick = () => downloadReceipt(receipt, "pdf");
      $("download-receipt-jpg").onclick = () => downloadReceipt(receipt, "jpg");
    } catch (e) {
      showToast(e.message);
      btn.disabled = false; btn.textContent = "Place Order";
      $("coupon-apply").disabled = false; $("coupon-remove").disabled = false;
      if (/stock|available|combo changed/i.test(e.message)) setTimeout(() => { location.href = offerId ? "/combo?id="+encodeURIComponent(offerId) : "cart.html"; }, 2500);
    }
  };
}
