const root = document.getElementById("checkout");
let items = Cart.get();
let charge = null;
let codPct = 0;
let appliedCoupon = null;

if (!items.length) {
  root.innerHTML = `<p class="empty">Your cart is empty.<br><br><a class="btn btn-primary" style="display:inline-block;padding:12px 24px" href="index.html">Shop now</a></p>`;
} else {
  init();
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
      ${items.map(i => `<div class="line"><span>${esc(i.name)}${i.size ? " (" + esc(i.size) + ")" : ""} x${i.qty}</span><span>${money(i.price * i.qty)}</span></div>`).join("")}
      <div class="line" style="border-top:1px solid var(--line);padding-top:8px"><span>Subtotal</span><span id="t-sub"></span></div>
      <div class="line" id="discount-line" hidden><span>Coupon discount</span><span id="t-discount"></span></div>
      <div class="line"><span>Delivery charge</span><span id="t-del"></span></div>
      <div class="line grand"><span>Total</span><span id="t-total"></span></div>
      <div class="muted" style="color:var(--muted);font-size:.85rem;margin-top:8px">Payment: Cash on Delivery</div>
      ${C.MESSENGER_URL ? `<a class="msg-pay" href="${esc(C.MESSENGER_URL)}" target="_blank" rel="noopener"><span class="social-icon" style="margin:0;width:34px;height:34px;flex:0 0 34px">${ICON_MSG}</span><span><b>বিকাশে পেমেন্ট করতে চান?</b><br>আগে আমাদের Messenger-এ মেসেজ দিন</span></a>` : ""}
    </div>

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
          couponCode: appliedCoupon?.code || "", expectedDiscount: appliedCoupon?.discount || 0,
          city: city.value, zone: zone.value, area: area.value,
          cityName: selText(city), zoneName: selText(zone), areaName: selText(area),
          items: items.map(i => ({ id: i.id, size: i.size || "", qty: i.qty }))
        })
      });
      localStorage.removeItem(Cart.key);
      track("purchase", { value: res.total, items: items.map(i => ({ id: i.id, name: i.name, price: i.price, qty: i.qty })) });
      updateCartCount();
      root.innerHTML = `
        <div class="done">
          <h2>Order placed!</h2>
          <p style="margin:10px 0">Order no: <b>${esc(res.orderNo)}</b></p>
          <p>Total to pay on delivery: <b>${money(res.total)}</b></p>
          <p style="color:var(--muted);margin-top:8px">We will contact you on ${esc(phone)} soon.</p>
          <p role="note" style="background:#fff3cd;color:#664d03;border:2px solid #e9b949;border-radius:12px;padding:16px;margin-top:20px;font-weight:700" lang="bn">রিসিপ্ট ছাড়া কোনো অভিযোগ গ্রহণযোগ্য নয়। তাই অনুগ্রহ করে রিসিপ্টটি ডাউনলোড করে সংরক্ষণ করুন।</p>
          <button type="button" class="btn btn-primary" id="download-receipt" style="margin-top:16px;padding:12px 24px">Download PDF</button>
          <button type="button" class="btn btn-primary" id="download-receipt-png" style="margin-top:16px;padding:12px 24px">Download Image (PNG)</button>
          <p id="receipt-status" role="status" style="margin-top:8px;font-size:.85rem">Choose PDF or image to save your receipt.</p>
          <a class="btn btn-primary" style="display:inline-block;margin-top:20px;padding:12px 24px" href="index.html">Continue shopping</a>
        </div>`;
      const receipt = { ...res, name, phone, address, city: selText(city), zone: selText(zone), area: selText(area), date: new Date().toISOString(), items: items.map(i => ({ ...i })) };
      $("download-receipt").onclick = () => downloadReceipt(receipt, "pdf");
      $("download-receipt-png").onclick = () => downloadReceipt(receipt, "png");
    } catch (e) {
      showToast(e.message);
      btn.disabled = false; btn.textContent = "Place Order";
      $("coupon-apply").disabled = false; $("coupon-remove").disabled = false;
      if (/stock|available/i.test(e.message)) setTimeout(() => { location.href = "cart.html"; }, 2500);
    }
  };
}

async function downloadReceipt(order, format = "pdf") {
  const button = $("download-receipt");
  button.disabled = true;
  $("download-receipt-png").disabled = true;
  $("receipt-status").textContent = "Preparing your receipt…";
  try {
    async function embedImage(source) {
      if (!source) return "";
      const url = new URL(source, location.href);
      if (!/^https?:$/.test(url.protocol)) return "";
      const response = await fetch(url.href, { signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error("Image unavailable");
      const blob = await response.blob();
      if (!blob.type.startsWith("image/")) throw new Error("Invalid image");
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    }
    const [logo, ...photos] = await Promise.all([embedImage("logo.png"), ...order.items.map(i => embedImage(i.image))]);
    const discount = Math.max(0, order.subtotal + order.charge + order.codFee - order.total);
    const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SOLIX Receipt ${esc(order.orderNo)}</title>
      <style> *{box-sizing:border-box}body{margin:0;background:#eee;font:15px system-ui,sans-serif;color:#171717}main{max-width:760px;margin:24px auto;background:white;padding:32px;border-top:6px solid #185b42}header{display:flex;justify-content:space-between;align-items:center;gap:20px}header img{width:110px;background:#161616;padding:8px}h1{font-size:24px}h2{font-size:17px;margin-top:26px}article{display:flex;gap:18px;border-bottom:1px solid #ddd;padding:18px 0;break-inside:avoid}article img{width:100px;height:120px;object-fit:contain}article p{margin:5px 0}.totals{margin:22px 0 22px auto;max-width:340px}.row{display:flex;justify-content:space-between;gap:15px;padding:6px 0}.grand{border-top:2px solid #185b42;font-size:19px;font-weight:bold}.customer{background:#f4f6f4;padding:18px;overflow-wrap:anywhere;white-space:pre-line}.notice{padding:16px;background:#fff3cd;border:1px solid #e9b949;color:#664d03;font-weight:bold}button{padding:12px 20px;cursor:pointer}@media(max-width:500px){main{margin:0;padding:20px}header{align-items:flex-start}h1{font-size:19px}}@media print{body{background:white}main{margin:0;max-width:none}.actions{display:none}}</style>
      <main><header><img src="${logo}" alt="SOLIX"><div><h1>Order Receipt</h1><b>#${esc(order.orderNo)}</b><p>${esc(new Date(order.date).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" }))} (Dhaka)</p></div></header>
      <h2>Ordered products</h2>${order.items.map((i,n) => `<article>${photos[n] ? `<img src="${photos[n]}" alt="${esc(i.name)}">` : ""}<div><b>${esc(i.name)}</b><p>Size / variant: ${esc(i.size || "Standard")}</p><p>Quantity: ${i.qty}</p><p>Unit price: ${money(i.price)}</p><b>${money(i.price * i.qty)}</b></div></article>`).join("")}
      <div class="totals"><div class="row"><span>Subtotal</span><span>${money(order.subtotal)}</span></div><div class="row"><span>Discount</span><span>−${money(discount)}</span></div><div class="row"><span>Delivery charge</span><span>${money(order.charge + order.codFee)}</span></div><div class="row grand"><span>Total due</span><span>${money(order.total)}</span></div><p>Cash on Delivery · Order placed (not proof of payment)</p></div>
      <h2>Customer details</h2><div class="customer"><b>${esc(order.name)}</b><br>${esc(order.phone)}<br>${esc(order.address)}<br>${esc([order.area,order.zone,order.city].filter(Boolean).join(", "))}</div>
      <p class="notice" lang="bn">রিসিপ্ট ছাড়া কোনো অভিযোগ গ্রহণযোগ্য নয়। তাই অনুগ্রহ করে রিসিপ্টটি ডাউনলোড করে সংরক্ষণ করুন।</p><p class="actions"><button onclick="window.print()">Print / Save as PDF</button></p></main></html>`;
    const blob = await renderReceiptFile(html, format);
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = `SOLIX-Receipt-${order.orderNo}.${format}`;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    $("receipt-status").textContent = `${format === "pdf" ? "PDF" : "Image"} receipt downloaded. Please keep it for your records.`;
  } catch (error) {
    $("receipt-status").textContent = "Could not download the receipt with its images. Please check your connection and try again. Your order is already placed.";
  } finally { button.disabled = false; $("download-receipt-png").disabled = false; }
}

async function renderReceiptFile(html, format) {
  async function library(src, ready) {
    if (ready()) return;
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.onload = () => ready() ? resolve() : reject(new Error("Receipt library unavailable"));
      script.onerror = () => { script.remove(); reject(new Error("Receipt library unavailable")); };
      document.head.appendChild(script);
    });
  }
  await library("https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js", () => window.html2canvas);
  if (format === "pdf") await library("https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js", () => window.jspdf);
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;left:-10000px;top:0;width:800px;height:1200px;border:0;pointer-events:none";
  try {
    await new Promise(resolve => {
      frame.onload = resolve;
      frame.srcdoc = html;
      document.body.appendChild(frame);
    });
    const doc = frame.contentDocument;
    doc.querySelector(".actions")?.remove();
    await doc.fonts.ready;
    await Promise.all(Array.from(doc.images, img => img.decode()));
    const main = doc.querySelector("main");
    const canvas = await window.html2canvas(main, { scale: 1.5, backgroundColor: "#ffffff", logging: false, windowWidth: 800 });
    if (format === "png") return await new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Image export failed")), "image/png"));
    const pdf = new window.jspdf.jsPDF({ unit: "mm", format: "a4" });
    const width = 190, pageHeight = 277;
    const pixelsPerPage = Math.floor(pageHeight * canvas.width / width);
    // Cut at section boundaries where possible, so product and customer blocks stay together.
    const rect = main.getBoundingClientRect();
    const scale = canvas.width / rect.width;
    const boundaries = Array.from(main.querySelectorAll("header, article, .totals, .customer, .notice"), el => Math.round((el.getBoundingClientRect().bottom - rect.top) * scale));
    let top = 0, page = 0;
    while (top < canvas.height) {
      let end = Math.min(top + pixelsPerPage, canvas.height);
      if (end < canvas.height) {
        const candidates = boundaries.filter(y => y > top + pixelsPerPage * .35 && y <= end);
        if (candidates.length) end = Math.max(...candidates);
      }
      const slice = document.createElement("canvas");
      slice.width = canvas.width; slice.height = end - top;
      slice.getContext("2d").drawImage(canvas, 0, top, canvas.width, slice.height, 0, 0, canvas.width, slice.height);
      if (page++) pdf.addPage();
      pdf.addImage(slice.toDataURL("image/jpeg", .95), "JPEG", 10, 10, width, slice.height * width / canvas.width);
      top = end;
    }
    return pdf.output("blob");
  } finally { frame.remove(); }
}

