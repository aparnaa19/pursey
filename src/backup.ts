// Turns everything saved into one copy, and brings a copy back.
import { DEFAULT_CATEGORIES, db, isShopping, type Category, type PayeeRule, type Transaction, type UploadedFile } from './db';
import { LAST_RESORT } from './categories';
import { isKindChoice } from './lib/categorise';
import { isRealDate } from './lib/dates';
import { isGone, merge, same, type Items } from './lib/merge';
import { cleanLook, DEFAULT_LOOK, getLook, setLook, type Look } from './look';

export class BadCopy extends Error {}

// 2 added the record of what was deleted, 3 the list of uploaded files. Older copies are still read.
const VERSION = 3;
const KINDS = ['spend', 'credit', 'refund', 'cashback', 'atm', 'not_spending'];
const SOURCES = ['cash', 'gpay', 'bank', 'card'];

export async function takeItems(): Promise<Items> {
  const [transactions, categories, rules, files] = await Promise.all([
    db.transactions.toArray(), db.categories.toArray(), db.rules.toArray(), db.files.toArray(),
  ]);
  const items: Items = { look: { ...getLook() } };
  for (const t of transactions) items[`t:${t.id}`] = t;
  for (const c of categories) items[`c:${c.id}`] = c;
  for (const r of rules) items[`r:${r.key}`] = r;
  for (const f of files) items[`f:${f.id}`] = f;
  return items;
}

/** What a phone holds before anything is added. */
const untouched = (): Items => ({
  look: { ...DEFAULT_LOOK },
  ...Object.fromEntries(DEFAULT_CATEGORIES.map((c) => [`c:${c.id}`, c])),
});

/** `number` goes up with every save, which shows when Google hands back an older copy. */
export const toText = (items: Items, number = 0) => JSON.stringify({ app: 'my-spending', version: VERSION, number, items });
export const numberOf = (text: string): number => Number(JSON.parse(text).number) || 0;

/** Checks everything first, so a damaged or wrong file changes nothing. */
export function fromText(text: string): Items {
  let copy;
  try {
    copy = JSON.parse(text);
  } catch {
    throw new BadCopy('This isn’t a backup I can read.');
  }
  if (copy?.app !== 'my-spending' || !copy.items || typeof copy.items !== 'object') {
    throw new BadCopy('This isn’t a backup I can read.');
  }
  if (copy.version > VERSION) throw new BadCopy('This backup is from a newer app. Close the app, open it again and retry.');
  const isText = (...values: unknown[]) => values.every((v) => typeof v === 'string');
  for (const [key, item] of Object.entries<any>(copy.items)) {
    const good =
      item && typeof item === 'object' &&
      (key === 'look' || (isGone(key) && item.gone === true) ||
        (key === `t:${item.id}` && isRealDate(item.date) && Number.isSafeInteger(item.amountPaise) && item.amountPaise > 0 &&
          KINDS.includes(item.kind) && SOURCES.includes(item.source) && isText(item.payee, item.note) &&
          (item.currency === undefined || item.currency === 'usd') &&
          (item.categoryId === null || isText(item.categoryId))) ||
        (key === `c:${item.id}` && isText(item.name) && Number.isFinite(item.order)) ||
        (key === `f:${item.id}` && isText(item.name) && Number.isFinite(item.at) && Array.isArray(item.ids) && isText(...item.ids)) ||
        (key === `r:${item.key}` && isText(item.name, item.categoryId)));
    if (!good) throw new BadCopy('This backup looks damaged, so I left everything as it was.');
  }
  return copy.items;
}

/** Combines a copy with this phone. `base` is what they last had in common, if they ever matched. */
export async function bringIn(copy: Items, base?: Items): Promise<Items> {
  const merged = await db.transaction('rw', db.transactions, db.categories, db.rules, db.files, async () => {
    const phone = await takeItems();
    const next = merge(base ?? untouched(), phone, copy, base ? 'phone' : 'copy');
    next[`c:${LAST_RESORT}`] ??= DEFAULT_CATEGORIES.find((c) => c.id === LAST_RESORT)!;
    delete next[`x:c:${LAST_RESORT}`];
    // One side may have deleted a file while the other added one with some of the same payments.
    for (const [key, item] of Object.entries(next) as [string, UploadedFile][]) {
      if (!key.startsWith('f:')) continue;
      for (const t of item.ids.map((id) => `t:${id}`)) {
        const payment = next[t] ?? phone[t] ?? copy[t];
        if (!payment) continue;
        next[t] = payment;
        delete next[`x:${t}`];
      }
    }
    // She made her own Shopping on one phone before the app had one: keep hers, unless the app's is in use.
    const entries = Object.entries(next) as [string, any][];
    if (entries.some(([k, c]) => k.startsWith('c:own-') && isShopping(c)) && !entries.some(([k, t]) => /^[tr]:/.test(k) && t.categoryId === 'shopping')) {
      delete next['c:shopping'];
    }
    // One side may have deleted a category the other was still using.
    for (const [key, item] of Object.entries(next) as [string, Transaction][]) {
      if ((key.startsWith('t:') || key.startsWith('r:')) && item.categoryId && !isKindChoice(item.categoryId) && !next[`c:${item.categoryId}`]) {
        next[key] = { ...item, categoryId: LAST_RESORT };
      }
    }
    const changed = <T>(letter: string) =>
      Object.keys(next).filter((k) => k.startsWith(letter) && !same(next[k], phone[k])).map((k) => next[k] as T);
    const gone = (letter: string) => Object.keys(phone).filter((k) => k.startsWith(letter) && !next[k]).map((k) => k.slice(2));
    await Promise.all([
      db.transactions.bulkPut(changed<Transaction>('t:')), db.transactions.bulkDelete(gone('t:')),
      db.categories.bulkPut(changed<Category>('c:')), db.categories.bulkDelete(gone('c:')),
      db.rules.bulkPut(changed<PayeeRule>('r:')), db.rules.bulkDelete(gone('r:')),
      db.files.bulkPut(changed<UploadedFile>('f:')), db.files.bulkDelete(gone('f:')),
    ]);
    return next;
  });
  merged.look = cleanLook(merged.look);
  if (!same(merged.look, getLook())) setLook(merged.look as Look);
  return merged;
}

export const countPayments = (items: Items) => Object.keys(items).filter((k) => k.startsWith('t:')).length;
