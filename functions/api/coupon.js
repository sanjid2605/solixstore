import { sb, json } from '../_lib/pathao.js';
import { serverSavings } from '../../combo.js';
import { couponDiscount } from '../_lib/coupons.js';

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json();
    if (!body.code || !Array.isArray(body.items) || !body.items.length || body.items.length > 20) return json({ error: 'Enter a coupon and add products to your cart.' }, 400);
    const items = body.items;
    if (items.some(i => !/^[0-9a-f-]{36}$/i.test(String(i.id)) || !Number.isInteger(i.qty) || i.qty < 1 || i.qty > 20)) return json({ error: 'Invalid cart.' }, 400);
    const ids = [...new Set(items.map(i => i.id))];
    const result = await sb(env, `/rest/v1/products?id=in.(${ids.join(',')})&select=id,price,is_stock_out`);
    if (!result.ok || !Array.isArray(result.data)) throw new Error('Could not check products.');
    const prices = new Map(result.data.filter(p => !p.is_stock_out).map(p => [p.id, Number(p.price)]));
    if (ids.some(id => !prices.has(id))) return json({ error: 'Some products are no longer available.' }, 409);
    const lines = items.map(i => ({ ...i, price: prices.get(i.id) }));
    if(await serverSavings(sb,env,lines))return json({error:"Combo discount already applies. Coupons cannot be combined."},409);
    const coupon = await couponDiscount(env, body.code, lines);
    return json({ ...coupon, subtotal: lines.reduce((sum, i) => sum + Math.round(i.price * 100) * i.qty, 0) / 100 });
  } catch (error) { return json({ error: error.message || 'Could not apply coupon.' }, 400); }
}
