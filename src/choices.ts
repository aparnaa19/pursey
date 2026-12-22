import { db, type Transaction } from './db';
import {
  CHOICES, decide, isKindChoice, isMoneyIn, knownCategory, matchRule, ownCategory, payeeKey, ruleFor, withoutRefund,
} from './lib/categorise';
import { worth } from './lib/money';
import { payeeFrom, spaced } from './lib/payee';

/** Choices about money received are remembered apart from choices about paying the same person. */
const IN = 'in:';

/** Her own choice first, then her own category named after the shop, then well-known shops and clear words. No category = she needs to choose. */
async function sorter() {
  const [rules, categories] = await Promise.all([db.rules.toArray(), db.categories.toArray()]);
  const paid = matchRule(rules.filter((r) => !r.key.startsWith(IN)));
  const received = matchRule(rules.filter((r) => r.key.startsWith(IN)).map((r) => ({ ...r, key: r.key.slice(IN.length) })));
  const exists = new Set(categories.map((c) => c.id));
  return (t: Transaction): Transaction => {
    if (t.source === 'cash' || t.single) return t;
    const choice = (isMoneyIn(t) ? received(withoutRefund(t)) : paid(t))?.categoryId;
    if (choice && (isKindChoice(choice) || exists.has(choice))) return decide(t, choice);
    if (t.kind !== 'spend') return t;
    const id = ownCategory(t, categories) ?? knownCategory(t);
    return { ...t, categoryId: id && exists.has(id) ? id : null };
  };
}

export async function categorise(transactions: Transaction[]): Promise<Transaction[]> {
  return transactions.map(await sorter());
}

/** Sorts what is already saved again. Nothing goes back to "not chosen". */
async function sortSaved(saved: { t: Transaction; next: Transaction }[]) {
  const sort = await sorter();
  const changed: Transaction[] = [];
  for (const { t, next } of saved) {
    const sorted = sort(next);
    if (sorted.kind === 'spend' && sorted.categoryId === null) sorted.categoryId = t.categoryId;
    if (sorted.payee !== t.payee || sorted.categoryId !== t.categoryId || sorted.kind !== t.kind || sorted.single !== t.single) changed.push(sorted);
  }
  await db.transactions.bulkPut(changed);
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
    await sortSaved(saved);
  });
}

/**
 * `choice` is a category, or one of CHOICES such as "Self transfer".
 * 'all' covers every payment from this payee, now and later. 'one' changes only this payment.
 */
export async function chooseCategory(t: Transaction, choice: string, scope: 'all' | 'one'): Promise<void> {
  await db.transaction('rw', db.transactions, db.rules, db.categories, async () => {
    if (scope === 'one') {
      if (!(await db.transactions.get(t.id))) return; // Deleted in the meantime.
      await db.transactions.put({ ...decide(t, choice), single: true });
      return;
    }
    const rule = ruleFor(withoutRefund(t), choice);
    const received = { ...rule, key: IN + rule.key };
    // A self transfer is one whichever way the money goes.
    await db.rules.bulkPut(choice === CHOICES.not_spending ? [rule, received] : [isMoneyIn(t) ? received : rule]);
    await sortSaved((await db.transactions.toArray()).filter((other) => other.source !== 'cash').map((other) => {
      const { single: _, ...next } = other;
      return { t: other, next: other.id === t.id ? next : other };
    }));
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
    group.totalPaise += worth(t);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.totalPaise - a.totalPaise);
}
