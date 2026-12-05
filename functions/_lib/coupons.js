import { sb } from './pathao.js';

export async function couponDiscount(env, rawCode, items) {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code) return { code: null, discount: 0 };
  if (!/^[A-Z0-9_-]{3,40}$/.test(code)) throw new Error('Invalid coupon code.');
  const result = await sb(env, `/rest/v1/coupons?code=eq.${encodeURIComponent(code)}&is_active=eq.true&select=code,discount_amount,product_ids`);
  if (!result.ok) throw new Error('Could not check coupon. Please try again.');
  const coupon = result.data?.[0];
  if (!coupon) throw new Error('This coupon is invalid or inactive.');
  const eligible = items.filter(i => coupon.product_ids.includes(i.id))
    .reduce((sum, i) => sum + Math.round(Number(i.price) * 100) * i.qty, 0);
  if (eligible <= 0) throw new Error('This coupon does not apply to the products in your cart.');
  return { code, discount: Math.min(eligible, Math.round(Number(coupon.discount_amount) * 100)) / 100 };
}
