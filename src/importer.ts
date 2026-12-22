import { categorise } from './choices';
import { db, type Transaction } from './db';
import { kindFrom, payeeFrom } from './lib/payee';
import type { StatementRow } from './lib/statement';

/** The same row always gets the same id, so adding a statement twice adds nothing new. */
export function toTransactions(rows: StatementRow[], isCard: boolean): Transaction[] {
  const seen = new Map<string, number>();
  return rows.map((row) => {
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
    };
  });
}

/** Adds what is new and says which those were. */
export async function addNew(transactions: Transaction[]): Promise<Transaction[]> {
  const sorted = await categorise(transactions);
  return db.transaction('rw', db.transactions, async () => {
    const already = await db.transactions.bulkGet(sorted.map((t) => t.id));
    const fresh = sorted.filter((_, i) => !already[i]);
    await db.transactions.bulkAdd(fresh);
    return fresh;
  });
}

export async function undoAdd(ids: string[]): Promise<void> {
  await db.transactions.bulkDelete(ids);
}
