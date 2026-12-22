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

/** "x:<key>" in a copy records that she deleted something. */
const GONE = 'x:';
export const isGone = (key: string) => key.startsWith(GONE);
export const withoutGone = (items: Items): Items => Object.fromEntries(Object.entries(items).filter(([key]) => !isGone(key)));

/**
 * `base` is what both sides had when they last matched, which shows who changed what.
 * Nothing is ever removed just because the copy doesn't have it: Google can hand back an older
 * copy. It is removed only if the copy says it was deleted, and it hasn't changed here since.
 * If both changed the same thing, `prefer` decides, except that a change always beats a delete.
 */
export function merge(base: Items, phone: Items, copy: Items, prefer: 'phone' | 'copy'): Items {
  const merged: Items = {};
  const gone = new Set(Object.keys(copy).filter(isGone));
  for (const key of new Set([base, phone, copy].flatMap(Object.keys))) {
    if (isGone(key)) continue;
    const [b, p, c] = [base[key], phone[key], copy[key]];
    let kept: object | undefined;
    if (p && c) kept = same(p, b) ? c : same(c, b) ? p : prefer === 'phone' ? p : c;
    else if (p) kept = gone.has(GONE + key) && same(p, b) ? undefined : p;
    else if (c) kept = same(c, b) ? undefined : c; // Unchanged there and missing here: she deleted it here.
    if (kept) {
      merged[key] = kept;
      gone.delete(GONE + key);
    } else if (b) gone.add(GONE + key);
  }
  for (const key of gone) merged[key] = { gone: true };
  return merged;
}
