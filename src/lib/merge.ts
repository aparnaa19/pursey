// Combines what is on this phone with a saved copy, without losing anything from either.

/** Everything saved, one entry per thing: "t:<id>" payments, "c:<id>" categories, "r:<key>" remembered shops, "look". */
export type Items = Record<string, object>;

const text = (item: object | undefined) =>
  item && JSON.stringify(Object.entries(item).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)));

export const same = (a: object | undefined, b: object | undefined) => text(a) === text(b);

export function sameItems(a: Items, b: Items): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => same(a[k], b[k]));
}

/**
 * `base` is what both sides had when they last matched, which shows who changed what:
 * something missing here but present in `base` was deleted here, not added there.
 * If both changed the same thing, `prefer` decides, except that a change always beats a delete.
 */
export function merge(base: Items, phone: Items, copy: Items, prefer: 'phone' | 'copy'): Items {
  const merged: Items = {};
  for (const key of new Set([...Object.keys(phone), ...Object.keys(copy)])) {
    const [b, p, c] = [base[key], phone[key], copy[key]];
    const kept = same(p, b) ? c : same(c, b) ? p : prefer === 'phone' ? (p ?? c) : (c ?? p);
    if (kept) merged[key] = kept;
  }
  return merged;
}
