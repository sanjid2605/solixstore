document.getElementById("lookup-form").addEventListener("submit", async event => {
  event.preventDefault();
  const button = document.getElementById("lookup-button");
  const message = document.getElementById("lookup-message");
  const result = document.getElementById("lookup-result");
  result.innerHTML = ""; button.disabled = true; message.textContent = "Checking your order…";
  try {
    const response = await fetch("/api/check-order", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", body: JSON.stringify({ orderId: document.getElementById("order-id").value, phone: document.getElementById("order-phone").value }) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not check your order.");
    const o = data.order;
    result.innerHTML = `<div class="order-card"><h2>Order #${esc(o.orderNo)}</h2><p>${esc(new Date(o.date).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" }))} (Dhaka)</p><p>Status: <b>${esc(o.status)}</b></p>${o.items.map(i => `<div class="item"><b>${esc(i.name)}</b><p>Size / variant: ${esc(i.size || "Standard")} · Quantity: ${esc(i.qty)}</p><div class="row"><span>${money(i.price)} each</span><b>${money(i.price * i.qty)}</b></div></div>`).join("")}<div class="row"><span>Subtotal</span><span>${money(o.subtotal)}</span></div><div class="row"><span>Discount</span><span>−${money(o.discount)}</span></div><div class="row"><span>Delivery charge</span><span>${money(Number(o.total) - Number(o.subtotal) + Number(o.discount))}</span></div><div class="row total"><span>Order total</span><span>${money(o.total)}</span></div><p>Payment method: Cash on Delivery</p></div>`;
    const controls = document.createElement("div");
    controls.innerHTML = `<p style="background:#fff3cd;color:#664d03;padding:16px;border-radius:10px;font-weight:bold" lang="bn">অভিযোগ যাচাইয়ের জন্য রিসিপ্ট দিন। এখান থেকে রিসিপ্ট ডাউনলোড করে সংরক্ষণ করুন; প্রয়োজনে আমাদের সহায়তা নিন।</p><button type="button" class="btn btn-primary" id="download-receipt">Download PDF</button><button type="button" class="btn btn-primary" id="download-receipt-jpg">Download Image (JPG)</button><p id="receipt-status" role="status" aria-live="polite"></p>`;
    result.appendChild(controls);
    document.getElementById("download-receipt").onclick = () => downloadReceipt(o, "pdf");
    document.getElementById("download-receipt-jpg").onclick = () => downloadReceipt(o, "jpg");
    message.textContent = "Order found. You can download your receipt below.";
  } catch (error) { message.textContent = error.message || "Could not check your order. Please try again."; }
  finally { button.disabled = false; }
});
