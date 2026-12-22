import { db, type Transaction } from './db';
import { knownCategory, matchRule, ownCategory, payeeKey, ruleFor } from './lib/categorise';
import { payeeFrom, spaced } from './lib/payee';

/** Her own choice first, then her own category named after the shop, then well-known shops and clear words. null = she needs to choose. */
async function categoriser() {
  const [rules, categories] = await Promise.all([db.rules.toArray(), db.categories.toArray()]);
  const match = matchRule(rules);
  const exists = new Set(categories.map((c) => c.id));
  return (t: Transaction): string | null => {
    const id = match(t)?.categoryId ?? ownCategory(t, categories) ?? knownCategory(t);
    return id && exists.has(id) ? id : null;
  };
}

const canBeSorted = (t: Transaction) => t.kind === 'spend' && t.source !== 'cash' && !t.single;

export async function categorise(transactions: Transaction[]): Promise<Transaction[]> {
  const find = await categoriser();
  return transactions.map((t) => (canBeSorted(t) ? { ...t, categoryId: find(t) } : t));
}

/** Run when the app opens, so payments added earlier benefit when the app learns new shops. */
export async function refreshSaved(): Promise<void> {
  await db.transaction('rw', db.transactions, db.rules, db.categories, async () => {
    const saved = (await db.transactions.toArray())
      .filter((t) => t.source !== 'cash')
      // Google Pay's names are already clear; the bank's are read out of its wording.
      .map((t) => ({ t, next: { ...t, payee: t.note && t.source !== 'gpay' ? payeeFrom(t.note) : t.payee } }));
    // When the app gets better at reading a name, her choice must follow the new name.
    for (const { t, next } of saved) {
      const old = payeeKey(t) !== payeeKey(next) && (await db.rules.get(payeeKey(t)));
      if (old && !(await db.rules.get(payeeKey(next)))) await db.rules.put(ruleFor(next, old.categoryId));
    }
    const find = await categoriser();
    const changed: Transaction[] = [];
    for (const { t, next } of saved) {
      if (canBeSorted(t)) next.categoryId = find(next) ?? t.categoryId;
      if (next.payee !== t.payee || next.categoryId !== t.categoryId) changed.push(next);
    }
    await db.transactions.bulkPut(changed);
  });
}

/** 'all' covers every payment from this payee, now and later. 'one' changes only this payment. */
export async function chooseCategory(t: Transaction, categoryId: string, scope: 'all' | 'one'): Promise<void> {
  await db.transaction('rw', db.transactions, db.rules, async () => {
    if (scope === 'one') {
      await db.transactions.update(t.id, { categoryId, single: true });
      return;
    }
    const rule = ruleFor(t, categoryId);
    await db.rules.put(rule);
    const match = matchRule(await db.rules.toArray());
    const same = await db.transactions
      .filter((other) => other.id === t.id || (canBeSorted(other) && match(other)?.categoryId === categoryId))
      .toArray();
    await db.transactions.bulkPut(same.map(({ single: _, ...other }) => ({ ...other, categoryId })));
  });
}

export interface PayeeGroup {
  key: string;
  payments: Transaction[];
  totalPaise: number;
}

/** Payments with no category, grouped by who was paid, biggest total first. */
export async function undecided(): Promise<PayeeGroup[]> {
  const groups = new Map<string, PayeeGroup>();
  for (const t of await db.transactions.filter((x) => x.kind === 'spend' && x.categoryId === null).toArray()) {
    const key = spaced(t.payee);
    const group = groups.get(key) ?? { key, payments: [], totalPaise: 0 };
    group.payments.push(t);
    group.totalPaise += t.amountPaise;
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.totalPaise - a.totalPaise);
}
