async function downloadReceipt(order, format = "pdf") {
  const button = document.getElementById("download-receipt");
  button.disabled = true;
  document.getElementById("download-receipt-jpg").disabled = true;
  document.getElementById("receipt-status").textContent = "Preparing your receipt…";
  try {
    class ProductPhotoError extends Error { name = "ProductPhotoError"; }
    async function embedImage(source) {
      if (typeof source !== "string" || !source.trim()) throw new Error("Missing image URL");
      const url = new URL(source, location.href);
      if (!/^https?:$/.test(url.protocol)) throw new Error("Invalid image URL");
      const response = await fetch(url.href, { signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error("Image unavailable");
      const blob = await response.blob();
      if (!blob.size || !blob.type.startsWith("image/")) throw new Error("Invalid image");
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    }
    if (!Array.isArray(order.items) || !order.items.length) throw new ProductPhotoError("No items");
    const embedded = new Map();
    function mainPhoto(item) {
      const source = item?.image;
      if (typeof source !== "string" || !source.trim()) throw new ProductPhotoError("Missing product photo");
      if (!embedded.has(source)) {
        embedded.set(source, embedImage(source).catch(() => embedImage(source)).catch(() => {
          throw new ProductPhotoError("Could not load product photo");
        }));
      }
      return embedded.get(source);
    }
    const photos = await Promise.all(order.items.map(mainPhoto));
    const logo = await embedImage("logo.png").catch(() => embedImage("logo.png"));
    const discount = Math.max(0, order.subtotal + order.charge + order.codFee - order.total);
    const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SOLIX Receipt ${esc(order.orderNo)}</title>
      <style> *{box-sizing:border-box}body{margin:0;background:#eee;font:15px system-ui,sans-serif;color:#171717}main{max-width:760px;margin:24px auto;background:white;padding:32px;border-top:6px solid #185b42}header{display:flex;justify-content:space-between;align-items:center;gap:20px}header img{width:110px;background:#161616;padding:8px}h1{font-size:24px}h2{font-size:17px;margin-top:26px}article{display:flex;gap:18px;border-bottom:1px solid #ddd;padding:18px 0;break-inside:avoid}article img{width:100px;height:120px;object-fit:contain}article p{margin:5px 0}.totals{margin:22px 0 22px auto;max-width:340px}.row{display:flex;justify-content:space-between;gap:15px;padding:6px 0}.grand{border-top:2px solid #185b42;font-size:19px;font-weight:bold}.customer{background:#f4f6f4;padding:18px;overflow-wrap:anywhere;white-space:pre-line}.notice{padding:16px;background:#fff3cd;border:1px solid #e9b949;color:#664d03;font-weight:bold}button{padding:12px 20px;cursor:pointer}@media(max-width:500px){main{margin:0;padding:20px}header{align-items:flex-start}h1{font-size:19px}}@media print{body{background:white}main{margin:0;max-width:none}.actions{display:none}}</style>
      <main><header><img src="${logo}" alt="SOLIX"><div><h1>Order Receipt</h1><b>#${esc(order.orderNo)}</b><p>${esc(new Date(order.date).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" }))} (Dhaka)</p></div></header>
      <h2>Ordered products</h2>${order.items.map((i,n) => `<article><img src="${photos[n]}" alt="${esc(i.name)}"><div><b>${esc(i.name)}</b><p>Size / variant: ${esc(i.size || "Standard")}</p><p>Quantity: ${i.qty}</p><p>Unit price: ${money(i.price)}</p><b>${money(i.price * i.qty)}</b></div></article>`).join("")}
      <div class="totals"><div class="row"><span>Subtotal</span><span>${money(order.subtotal)}</span></div><div class="row"><span>Discount</span><span>−${money(discount)}</span></div><div class="row"><span>Delivery charge</span><span>${money(order.charge + order.codFee)}</span></div><div class="row grand"><span>Total due</span><span>${money(order.total)}</span></div><p>Cash on Delivery · ${esc(order.status || "Order placed")} (not proof of payment)</p></div>
      <h2>Customer details</h2><div class="customer"><b>${esc(order.name)}</b><br>${esc(order.phone)}<br>${esc(order.address)}<br>${esc([order.area,order.zone,order.city].filter(Boolean).join(", "))}</div>
      <p class="notice" lang="bn">অভিযোগ যাচাইয়ের জন্য রিসিপ্ট দিন। রিসিপ্ট না থাকলে Order ID ও ফোন নম্বর দিয়ে Check Order থেকে সংগ্রহ করুন অথবা আমাদের সহায়তা নিন।</p><p class="actions"><button onclick="window.print()">Print / Save as PDF</button></p></main></html>`;
    const blob = await renderReceiptFile(html, format);
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = `SOLIX-Receipt-${order.orderNo}.${format}`;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    document.getElementById("receipt-status").textContent = `${format === "pdf" ? "PDF" : "Image"} receipt downloaded. Please keep it for your records.`;
  } catch (error) {
    document.getElementById("receipt-status").textContent = error.name === "ProductPhotoError"
      ? "পণ্যের মূল ছবি লোড হয়নি, তাই রিসিপ্ট ডাউনলোড হয়নি। আবার চেষ্টা করুন। অর্ডারটি সংরক্ষিত আছে।"
      : "রিসিপ্ট ডাউনলোড হয়নি। আবার চেষ্টা করুন। অর্ডারটি সংরক্ষিত আছে।";
  } finally { button.disabled = false; document.getElementById("download-receipt-jpg").disabled = false; }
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
    await Promise.all(Array.from(doc.images, async img => {
      try { await img.decode(); }
      catch (error) {
        if (!img.closest("article")) throw error;
        const photoError = new Error("Invalid product photo");
        photoError.name = "ProductPhotoError";
        throw photoError;
      }
    }));
    const main = doc.querySelector("main");
    const canvas = await window.html2canvas(main, { scale: 1.5, backgroundColor: "#ffffff", logging: false, windowWidth: 800 });
    if (format === "jpg") return await new Promise((resolve, reject) => canvas.toBlob(blob => blob?.type === "image/jpeg" ? resolve(blob) : reject(new Error("Image export failed")), "image/jpeg", .95));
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


