/** HTML escape helper adapted from the public E-Commerce Website project's common.js. */
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}
export function formatMoney(value, currency = '৳', locale = 'en-US') {
  const amount = Number(value);
  if (!Number.isFinite(amount)) throw new TypeError('value must be numeric');
  return `${currency}${amount.toLocaleString(locale)}`;
}
export function cartCount(items) {
  if (!Array.isArray(items)) throw new TypeError('items must be an array');
  return items.reduce((count, item) => count + Math.max(0, Number(item?.qty) || 0), 0);
}
export function cartSubtotal(items) {
  if (!Array.isArray(items)) throw new TypeError('items must be an array');
  return items.reduce((subtotal, item) => subtotal + (Number(item?.price) || 0) * Math.max(0, Number(item?.qty) || 0), 0);
}
