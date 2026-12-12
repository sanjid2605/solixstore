import { sb, json } from "../_lib/pathao.js";

export async function onRequestPost({ request, env }) {
  const reply = (body, status = 200) => json(body, status, { "Cache-Control": "no-store" });
  let body;
  try { body = await request.json(); } catch { return reply({ error: "Enter your order ID and phone number." }, 400); }
  const id = String(body?.orderId || "").trim().replace(/^#/, "").toLowerCase();
  const phone = String(body?.phone || "").replace(/[\s-]/g, "").replace(/^\+?88/, "");
  if (!/^(?:[a-f0-9]{8}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/.test(id) || !/^01[3-9]\d{8}$/.test(phone)) {
    return reply({ error: "Enter a valid order ID and 11-digit phone number." }, 400);
  }
  // Restrict both credentials in the database; never expose other orders on this phone.
  const filter = id.length === 8 ? `id=gte.${id}-0000-0000-0000-000000000000&id=lte.${id}-ffff-ffff-ffff-ffffffffffff` : `id=eq.${id}`;
  try {
    const result = await sb(env, `/rest/v1/orders?${filter}&phone=eq.${phone}&select=id,created_at,items,subtotal,discount_amount,total,status&limit=2`);
    if (!result.ok || !Array.isArray(result.data)) return reply({ error: "Could not check your order. Please try again." }, 503);
    if (result.data.length !== 1) return reply({ error: "No matching order found. Check both your order ID and phone number." }, 404);
    const o = result.data[0];
    return reply({ order: { orderNo: o.id.slice(0,8).toUpperCase(), date: o.created_at,
      items: (o.items || []).map(i => ({ name: i.name, size: i.size, qty: i.qty, price: i.price })),
      subtotal: o.subtotal, discount: o.discount_amount || 0, total: o.total,
      status: o.status === "cancelled" ? "Cancelled" : "Order received" } });
  } catch { return reply({ error: "Could not check your order. Please try again." }, 503); }
}
