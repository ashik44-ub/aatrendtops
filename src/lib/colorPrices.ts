/**
 * Per-colour prices — Admin → Products can set a different price for each
 * colour of a product (e.g. Red ৳800, Blue ৳1,000 on a ৳900 base). Stored
 * as overrides on the product: a colour with no override costs the base
 * price. Pure functions only: no mongoose, no Node-only imports, so the
 * admin API, the storefront and the orders re-pricing all share them.
 */

export interface ColorPrice {
  name: string;
  price: number;
}

/** Validate + dedupe a colour-price list from the admin form (first wins). */
export function cleanColorPrices(input: unknown): ColorPrice[] {
  if (!Array.isArray(input)) return [];
  const out: ColorPrice[] = [];
  for (const x of input) {
    const o = (x ?? {}) as Record<string, unknown>;
    const name = String(o.name ?? "").trim();
    const price = Math.max(0, Math.round(Number(o.price) || 0));
    if (!name || price <= 0) continue;
    if (out.some((c) => c.name === name)) continue;
    out.push({ name, price });
  }
  return out;
}

/** The price of one colour: its override, or the product's base price. */
export function priceForColor(
  list: ColorPrice[] | undefined | null,
  colorName: string,
  basePrice: number
): number {
  const hit = (list ?? []).find((c) => c.name === colorName);
  return hit ? hit.price : basePrice;
}

/** The lowest price a customer can pay for this product (cards show
    "From ৳X" when a colour costs less than the base price). */
export function minColorPrice(
  list: ColorPrice[] | undefined | null,
  basePrice: number
): number {
  let min = basePrice;
  for (const c of list ?? []) if (c.price > 0 && c.price < min) min = c.price;
  return min;
}
