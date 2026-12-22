import { categorise } from './choices';
import { isMoneyIn, isShop } from './lib/categorise';
import type { GpayDetails } from './lib/gpay';
import { db, type Transaction, type TransactionKind } from './db';
import { gpayName, kindFrom, payeeFrom } from './lib/payee';
import type { StatementRow } from './lib/statement';

/** The same row always gets the same id, so adding a statement twice adds nothing new. */
export function toTransactions(rows: StatementRow[], isCard: boolean, isDollars = false): Transaction[] {
  const seen = new Map<string, number>();
  return rows.map((row) => {
    if (row.gpay) return fromGpay(row, row.gpay, seen);
    const key = [
      'bank', row.date, row.direction, row.amountPaise, row.balancePaise ?? '',
      row.description.toLowerCase().replace(/[^a-z0-9]/g, ''),
    ].join('|');
    // Two identical rows in one file are two real payments.
    const copy = (seen.get(key) ?? 0) + 1;
    seen.set(key, copy);
    return {
      id: `${key}|${copy}`,
      date: row.date,
      amountPaise: row.amountPaise,
      kind: kindFrom(row.description, row.direction, isCard),
      categoryId: null,
      payee: payeeFrom(row.description),
      note: row.description,
      source: isCard ? 'card' : 'bank',
      ...(isDollars && { currency: 'usd' as const }),
    };
  });
}

function fromGpay(row: StatementRow, { type, payee, ref, time, account }: GpayDetails, seen: Map<string, number>): Transaction {
  let id = `gpay|${ref}|${row.direction}|${row.amountPaise}`;
  if (!ref) {
    const key = ['gpay', row.date, time, row.direction, row.amountPaise, payee.toLowerCase()].join('|');
    const copy = (seen.get(key) ?? 0) + 1;
    seen.set(key, copy);
    id = `${key}|${copy}`;
  }
  const name = gpayName(payee);
  const kind: TransactionKind =
    type === 'self' ? 'not_spending'
    : type === 'paid' ? 'spend'
    : /cash ?back|google pay|\brewards?\b/i.test(name) ? 'cashback'
    : isShop(name) ? 'refund'
    : 'credit';
  return {
    id,
    date: row.date,
    amountPaise: row.amountPaise,
    kind,
    categoryId: null,
    payee: type === 'self' ? `Self transfer to ${name}` : kind === 'refund' ? `${name} refund` : name,
    // Starts with UPI, like the bank's own wording.
    note: ['UPI', ref, account].filter(Boolean).join(' '),
    source: 'gpay',
  };
}

/**
 * The same UPI payment has the same number in Google Pay and in every bank statement.
 * 'other-side' gives the matching entry for the opposite direction.
 */
function upiPayment(t: Transaction, side: 'this-side' | 'other-side' = 'this-side'): string | null {
  // Account numbers can be 12 digits too, so only trust a line that says it is UPI.
  const ref = /upi/i.test(t.note) ? /(?<!\d)\d{12}(?!\d)/.exec(t.note)?.[0] : null;
  if (!ref) return null;
  return `${ref}|${t.amountPaise}|${isMoneyIn(t) === (side === 'this-side') ? 'in' : 'out'}`;
}

/** Adds what is new and says which those were. */
export async function addNew(transactions: Transaction[]): Promise<Transaction[]> {
  const sorted = await categorise(transactions);
  return db.transaction('rw', db.transactions, async () => {
    const saved = await db.transactions.toArray();
    const ids = new Set(saved.map((t) => t.id));
    const byPayment = new Map(saved.filter((t) => t.source !== 'cash').map((t) => [upiPayment(t), t]));
    const find = (payment: string | null) => (payment ? byPayment.get(payment) : undefined);
    const fresh: Transaction[] = [];
    const better: Transaction[] = [];
    for (const t of sorted) {
      if (ids.has(t.id)) continue;
      ids.add(t.id); // One file can also list the same UPI payment twice.
      const same = find(upiPayment(t));
      const otherSide = find(upiPayment(t, 'other-side'));
      if (!same && otherSide) {
        // It left one of her accounts and arrived in another (or came straight back), so nothing was spent or earned.
        fresh.push({ ...t, kind: 'not_spending', categoryId: null, single: true });
        if (otherSide.kind !== 'not_spending') better.push({ ...otherSide, kind: 'not_spending', categoryId: null, single: true });
      } else if (!same) fresh.push(t);
      // Google Pay writes names more clearly than the bank, so keep its version. Her own choice stays.
      else if (t.source === 'gpay' && same.source !== 'gpay') {
        better.push({ ...t, id: same.id, ...(same.single && { kind: same.kind, categoryId: same.categoryId, single: true }) });
      }
    }
    await db.transactions.bulkAdd(fresh);
    await db.transactions.bulkPut(better);
    return fresh;
  });
}

/** Earlier versions saved dollar statements as if they were rupees. Adding the same file again puts that right. */
export async function markDollars(transactions: Transaction[]): Promise<number> {
  const ids = transactions.filter((t) => t.currency === 'usd').map((t) => t.id);
  return db.transactions.where('id').anyOf(ids).filter((t) => t.currency !== 'usd').modify({ currency: 'usd' });
}

export async function undoAdd(ids: string[]): Promise<void> {
  await db.transactions.bulkDelete(ids);
}
