import { serverSavings } from "../../combo.js";
import { pathao, json, getPricing, sb, cartWeightKg } from "../_lib/pathao.js";

const SIZES = ["S", "M", "L", "XL", "XXL"];

async function isAdmin(request, env) {
  const authorization = request.headers.get("Authorization") || "";
  if (!/^Bearer\s+\S+$/i.test(authorization)) return false;
  try {
    const response = await fetch(env.SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/rpc/is_store_admin", {
      method: "POST",
      headers: {
        apikey: String(env.SUPABASE_SERVICE_KEY),
        Authorization: authorization,
        "Content-Type": "application/json"
      },
      body: "{}"
    });
    return response.ok && await response.json() === true;
  } catch {
    return false;
  }
}

export async function onRequestPost({ request, env }) {
  if (![ "solixbd.me", "www.solixbd.me", "solixstore.pages.dev" ].includes(new URL(request.url).hostname)) {
    return json({ error: "Manual orders are disabled on development previews." }, 403);
  }
  if (!await isAdmin(request, env)) return json({ error: "Admin authorization required." }, 403);

  let body;
  try { body = await request.json(); }
  catch { return json({ error: "Bad request." }, 400); }

  const name = String(body.name || "").trim().slice(0, 100);
  const phone = String(body.phone || "").replace(/[\s-]/g, "").replace(/^\+?88/, "");
  const location = String(body.location || "").trim().slice(0, 240);
  const createPathao = body.createPathao === true;
  const city = String(body.city || "");
  const zone = String(body.zone || "");
  const area = String(body.area || "");
  const cityName = String(body.cityName || "").slice(0, 60);
  const zoneName = String(body.zoneName || "").slice(0, 60);
  const areaName = String(body.areaName || "").slice(0, 60);

  if (name.length < 2) return json({ error: "Enter the customer name." }, 400);
  if (!/^01[3-9]\d{8}$/.test(phone)) return json({ error: "Enter a valid 11-digit phone number." }, 400);
  if (location.length < 3) return json({ error: "Enter the customer location." }, 400);
  if (createPathao && (!/^\d+$/.test(city) || !/^\d+$/.test(zone))) {
    return json({ error: "Select Pathao city and zone." }, 400);
  }
  if (!Array.isArray(body.items) || !body.items.length || body.items.length > 20) {
    return json({ error: "Add at least one product." }, 400);
  }

  const merged = new Map();
  for (const raw of body.items) {
    const id = String(raw.id || "");
    const size = String(raw.size || "");
    const qty = Number.parseInt(raw.qty, 10);
    if (!/^[0-9a-f-]{36}$/i.test(id) || !(qty >= 1 && qty <= 20) || (size && !SIZES.includes(size))) {
      return json({ error: "Invalid product selection." }, 400);
    }
    const key = id + "|" + size;
    merged.set(key, { id, size, qty: (merged.get(key)?.qty || 0) + qty });
  }
  const selections = [...merged.values()];
  const ids = [...new Set(selections.map(item => item.id))];
  const productsResult = await sb(env, `/rest/v1/products?id=in.(${ids.join(",")})&select=id,name,price,has_sizes,is_stock_out`);
  if (!productsResult.ok || !Array.isArray(productsResult.data)) return json({ error: "Could not check products." }, 500);
  const products = Object.fromEntries(productsResult.data.map(product => [product.id, product]));

  const orderItems = [];
  let subtotal = 0;
  let quantity = 0;
  for (const selected of selections) {
    const product = products[selected.id];
    if (!product || product.is_stock_out) return json({ error: "A selected product is unavailable." }, 409);
    if (product.has_sizes && !selected.size) return json({ error: "Select a size for every sized product." }, 400);
    const size = product.has_sizes ? selected.size : "";
    const price = Number(product.price);
    orderItems.push({ id: product.id, name: product.name, size, qty: selected.qty, price });
    subtotal += price * selected.qty;
    quantity += selected.qty;
  }

  let combo;
  try { combo = await serverSavings(sb, env, orderItems, body.offerId); }
  catch { return json({error:"Cannot verify combo. Retry."},503); }
  if ((body.offerId && !combo) || combo !== Number(body.expectedCombo || 0)) return json({error:"Combo changed. Reopen the order form."},409);
  const discount = combo || Math.round(Math.max(0, Number(body.discount) || 0) * 100) / 100;
  if (discount > subtotal) return json({ error: "Discount cannot exceed the product subtotal." }, 400);

  const weight = await cartWeightKg(env, selections);
  let deliveryCharge = Math.round(Math.max(0, Number(body.deliveryCharge) || 0) * 100) / 100;
  let codFee = 0;
  let total;
  if (createPathao) {
    let pricing;
    try { pricing = await getPricing(env, city, zone, weight); }
    catch { return json({ error: "Could not calculate the Pathao delivery charge." }, 502); }
    deliveryCharge = pricing.charge;
    const base = subtotal - discount + deliveryCharge;
    total = pricing.codPct > 0 ? Math.ceil(base / (1 - pricing.codPct)) : Math.round(base);
    codFee = pricing.codPct > 0 ? Math.round((total - base) * 100) / 100 : 0;
  } else {
    total = Math.round((subtotal - discount + deliveryCharge) * 100) / 100;
  }

  const stockItems = orderItems.map(item => ({ id: item.id, size: item.size, qty: item.qty }));
  const reserve = await sb(env, "/rest/v1/rpc/reserve_stock", {
    method: "POST", body: JSON.stringify({ p_items: stockItems })
  });
  if (!reserve.ok) return json({ error: "Some selected items are no longer in stock." }, 409);

  const row = {
    customer_name: name,
    phone,
    city: createPathao ? cityName : "",
    zone: createPathao ? zoneName : "",
    area: createPathao ? areaName : "",
    address: location,
    items: orderItems,
    subtotal,
    coupon_code: null,
    discount_amount: discount,
    delivery_charge: deliveryCharge,
    cod_fee: codFee,
    total,
    status: "new",
    pathao_status: createPathao ? "pending" : "not_requested",
    order_source: "messenger",
    delivery_method: createPathao ? "pathao" : "self_delivery"
  };

  const inserted = await sb(env, "/rest/v1/orders", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify(row)
  });
  if (!inserted.ok || !Array.isArray(inserted.data) || !inserted.data[0]) {
    await sb(env, "/rest/v1/rpc/release_stock", { method: "POST", body: JSON.stringify({ p_items: stockItems }) });
    return json({ error: "Could not save the manual order." }, 500);
  }
  const order = inserted.data[0];

  let consignment = null;
  let pathaoStatus = createPathao ? "failed" : "not_requested";
  if (createPathao) {
    try {
      const fullAddress = [location, areaName, zoneName, cityName].filter(Boolean).join(", ");
      const description = orderItems.map(item => `${item.name}${item.size ? " (" + item.size + ")" : ""} x${item.qty}`).join(", ").slice(0, 200);
      const created = await pathao(env, "POST", "/aladdin/api/v1/orders", {
        store_id: Number(env.PATHAO_STORE_ID),
        merchant_order_id: order.id,
        recipient_name: name,
        recipient_phone: phone,
        recipient_address: fullAddress,
        delivery_type: 48,
        item_type: 2,
        special_instruction: "Messenger order",
        item_quantity: quantity,
        item_weight: String(weight),
        item_description: description,
        amount_to_collect: total
      });
      consignment = created.json?.data?.consignment_id || null;
      if (created.ok && consignment) pathaoStatus = "created";
    } catch {}
    await sb(env, `/rest/v1/orders?id=eq.${order.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        pathao_consignment_id: consignment ? String(consignment) : null,
        pathao_status: pathaoStatus
      })
    });
  }

  try {
    if (env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID) {
      const productsText = orderItems.map(item => `${item.name}${item.size ? " (" + item.size + ")" : ""} x${item.qty}`).join("\n");
      const message = `New Messenger order #${order.id.slice(0, 8).toUpperCase()}\n${name}\n${phone}\n${location}\n\n${productsText}\n\nTotal: ${total}\nDelivery: ${createPathao ? "Pathao" : "Self / nearby"}\nPathao: ${pathaoStatus}`;
      await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text: message })
      });
    }
  } catch {}

  return json({
    ok: true,
    orderNo: order.id.slice(0, 8).toUpperCase(),
    subtotal,
    discount,
    deliveryCharge,
    codFee,
    total,
    pathaoStatus
  });
}
