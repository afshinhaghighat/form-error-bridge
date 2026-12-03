/**
 * Stable, valid DOM id for a field's error message, for use with `aria-describedby`.
 * `errorIdFor('items.0.qty', 'checkout')` -> `"checkout-items-0-qty-error"`.
 */
export function errorIdFor(path: string, prefix = 'feb'): string {
  const safe = path.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  const safePrefix = prefix.replace(/[^A-Za-z0-9_-]+/g, '');
  return `${safePrefix || 'feb'}-${safe || 'form'}-error`;
}
