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
  if (rule?.ids?.length !== 2 || rule.ids[0] === rule.ids[1]) return 0;
  const counts = rule.ids.map(id => items.reduce((n,i) =>
    n + (i.id === id && eligible(rule,i,now) ? Number(i.qty) : 0), 0));
  return Math.min(...counts) * 2 * rule.off;
}

export async function serverSavings(sb, env, items, offerId) {
  // A complete pair also qualifies in the regular cart.
  const result = await sb(env, "/rest/v1/settings?key=eq.quantity_combo&select=value");
  if (!result.ok) throw new Error("Cannot verify combo. Please retry.");
  const rule = JSON.parse(result.data?.[0]?.value || "null");
  return (!offerId || rule?.slug === offerId) ? savings(rule, items) : 0;
}
