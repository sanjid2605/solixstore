// Shared by the storefront and Pages Functions. Prices come from products at checkout.
export async function readCombo(db) {
  const {data, error} = await db.from("settings").select("value").eq("key","quantity_combo").maybeSingle();
  if (error) throw error;
  return JSON.parse(data?.value || "null");
}

export function eligible(rule, item, now = Date.now()) {
  return rule?.active === true && Array.isArray(rule.ids) && rule.ids.includes(item.id)
    && Number.isInteger(rule.min) && rule.min >= 2 && Number.isInteger(rule.off)
    && rule.off > 0 && Number(item.price) > rule.off
    && (!rule.start || now >= Date.parse(rule.start))
    && (!rule.end || now < Date.parse(rule.end));
}

export function savings(rule, items, now = Date.now()) {
  const count = items.reduce((n,i) => n + (eligible(rule,i,now) ? Number(i.qty) : 0), 0);
  return count && count >= rule.min ? count * rule.off : 0;
}

export function badge(rule, item) {
  if (!eligible(rule,item)) return "";
  return '<div style="color:#9c6300;background:#fff2cd;border-radius:8px;padding:6px 9px;margin:7px 0;font-size:.82rem;font-weight:700">Mix &amp; match · Buy '
    + rule.min + '+ for ৳' + (Number(item.price)-rule.off) + ' each</div>';
}

export async function serverSavings(sb, env, items) {
  const result = await sb(env, "/rest/v1/settings?key=eq.quantity_combo&select=value");
  if (!result.ok) throw new Error("Cannot verify combo. Please retry.");
  return savings(JSON.parse(result.data?.[0]?.value || "null"), items);
}
