// Turns everything saved into one copy, and brings a copy back.
import { DEFAULT_CATEGORIES, db, type Category, type PayeeRule, type Transaction } from './db';
import { LAST_RESORT } from './categories';
import { isKindChoice } from './lib/categorise';
import { isRealDate } from './lib/dates';
import { isGone, merge, same, type Items } from './lib/merge';
import { cleanLook, DEFAULT_LOOK, getLook, setLook, type Look } from './look';

export class BadCopy extends Error {}

// 2 added the record of what was deleted. Older copies are still read.
const VERSION = 2;
const KINDS = ['spend', 'credit', 'refund', 'cashback', 'atm', 'not_spending'];
const SOURCES = ['cash', 'gpay', 'bank', 'card'];

export async function takeItems(): Promise<Items> {
  const [transactions, categories, rules] = await Promise.all([
    db.transactions.toArray(), db.categories.toArray(), db.rules.toArray(),
  ]);
  const items: Items = { look: { ...getLook() } };
  for (const t of transactions) items[`t:${t.id}`] = t;
  for (const c of categories) items[`c:${c.id}`] = c;
  for (const r of rules) items[`r:${r.key}`] = r;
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
        (key === `r:${item.key}` && isText(item.name, item.categoryId)));
    if (!good) throw new BadCopy('This backup looks damaged, so I left everything as it was.');
  }
  return copy.items;
}

/** Combines a copy with this phone. `base` is what they last had in common, if they ever matched. */
export async function bringIn(copy: Items, base?: Items): Promise<Items> {
  const merged = await db.transaction('rw', db.transactions, db.categories, db.rules, async () => {
    const phone = await takeItems();
    const next = merge(base ?? untouched(), phone, copy, base ? 'phone' : 'copy');
    next[`c:${LAST_RESORT}`] ??= DEFAULT_CATEGORIES.find((c) => c.id === LAST_RESORT)!;
    delete next[`x:c:${LAST_RESORT}`];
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
    ]);
    return next;
  });
  merged.look = cleanLook(merged.look);
  if (!same(merged.look, getLook())) setLook(merged.look as Look);
  return merged;
}

export const countPayments = (items: Items) => Object.keys(items).filter((k) => k.startsWith('t:')).length;
