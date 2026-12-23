import Dexie, { type EntityTable } from 'dexie';
import { ALL, daysOf, isRealDate, lastMonth, monthOf } from './lib/dates';
import type { Items } from './lib/merge';

export type TransactionKind =
  | 'spend'
  | 'credit' // money received, other than refunds and cashback
  | 'refund'
  | 'cashback'
  | 'atm' // cash taken out: "Moved to cash", not spending
  | 'not_spending'; // own transfers, savings, card bill payments

export interface Transaction {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  /** Always above zero. `kind` says which way the money went. In cents when `currency` is 'usd'. */
  amountPaise: number;
  /** Not set = rupees. */
  currency?: 'usd';
  kind: TransactionKind;
  /** null = not chosen yet */
  categoryId: string | null;
  /** Shop or person. Empty for cash entries. */
  payee: string;
  note: string;
  source: 'cash' | 'gpay' | 'bank' | 'card';
  /** She chose the category for this one payment only, so her choice for the payee leaves it alone. */
  single?: true;
}

/** A remembered choice for everything from one payee. */
export interface PayeeRule {
  key: string;
  name: string;
  categoryId: string;
  /** A shop paid by card, so longer versions of the name count too. Not set for people. */
  shop?: true;
}

export interface Category {
  id: string;
  name: string;
  order: number;
  /** She made this one. The app never removes or renames it. */
  own?: true;
  /** Chosen look, for her own categories or ones she changed. Names from ICONS in Icon.tsx. */
  icon?: string;
  colour?: string;
}

/** A file she uploaded. The PDF itself isn't kept, only its name and which payments are in it. */
export interface UploadedFile {
  /** Worked out from the payments, so the same file again is the same entry. */
  id: string;
  name: string;
  /** When it was uploaded. */
  at: number;
  /** Payments in this file. Another file can have some of them too. */
  ids: string[];
}

/** The Google backup: what the phone and the copy had in common when they last matched. */
export interface SyncState {
  id: 'google';
  fileId: string;
  items: Items;
  email: string;
  at: number;
  /** The number of the newest copy this phone has seen. */
  number?: number;
}

export const isShopping = (c: Category) => c.name.trim().toLowerCase() === 'shopping';

export const DEFAULT_CATEGORIES: Category[] = [
  ['food', 'Food & eating out'],
  ['groceries', 'Groceries'],
  ['beauty', 'Skincare & beauty'],
  ['clothes', 'Clothes'],
  ['travel', 'Travel'],
  ['bills', 'Bills & recharge'],
  ['health', 'Health'],
  ['home', 'Home & rent'],
  ['entertainment', 'Entertainment'],
  ['gifts', 'Gifts & family'],
  ['misc', 'Miscellaneous'],
  ['other', 'Other'],
].map(([id, name], order): Category => ({ id, name, order }));
// Added later, between Clothes and Travel. The others keep their numbers, so older backups still match.
const SHOPPING: Category = { id: 'shopping', name: 'Shopping', order: 3.5 };
DEFAULT_CATEGORIES.splice(4, 0, SHOPPING);

// The app's first name. Changing it would leave everyone's saved data behind.
export const db = new Dexie('my-spending', {
  // Written to the phone's storage before we say it's saved, in case the phone closes the app.
  chromeTransactionDurability: 'strict',
  // Always read what is really saved.
  cache: 'disabled',
}) as Dexie & {
  transactions: EntityTable<Transaction, 'id'>;
  categories: EntityTable<Category, 'id'>;
  rules: EntityTable<PayeeRule, 'key'>;
  sync: EntityTable<SyncState, 'id'>;
  files: EntityTable<UploadedFile, 'id'>;
};

db.version(1).stores({
  transactions: 'id, date',
  categories: 'id, order',
});

db.version(2).stores({ rules: 'key' });
db.version(3).upgrade(async (tx) => {
  // Phones that already had the first 11: put Miscellaneous just before Other.
  await tx.table('categories').put({ id: 'misc', name: 'Miscellaneous', order: 9.5 });
});

db.version(4).stores({ sync: 'id' });
// Early versions could add made-up entries for testing. Clear any that are left.
db.version(5).upgrade((tx) => tx.table('transactions').where('id').startsWith('demo-').delete());

db.version(6).stores({ files: 'id' });
db.version(7).upgrade(async (tx) => {
  const categories: Category[] = await tx.table('categories').toArray();
  // She may have made one herself already.
  if (!categories.some(isShopping)) await tx.table('categories').put(SHOPPING);
});

// Runs once, the first time the app is opened on a device.
db.on('populate', (tx) => {
  tx.table('categories').bulkAdd(DEFAULT_CATEGORIES);
});

export interface CashEntry {
  amountPaise: number;
  /** Only for a new entry: changing one keeps the currency it has. */
  currency?: 'usd';
  /** null when it is money received. */
  categoryId: string | null;
  date: string;
  note: string;
}

function checkCashEntry(entry: CashEntry) {
  if (!Number.isSafeInteger(entry.amountPaise) || entry.amountPaise <= 0) {
    throw new Error('Amount must be whole paise above zero');
  }
  if (!isRealDate(entry.date)) throw new Error('Not a real date');
}

// crypto.randomUUID is missing on plain http pages, so build the id from random bytes.
export function newId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}

export async function addCash(entry: CashEntry, kind: 'spend' | 'credit' = 'spend'): Promise<string> {
  checkCashEntry(entry);
  if ((kind === 'spend') !== Boolean(entry.categoryId)) throw new Error('Only spending has a category');
  const id = newId();
  await db.transactions.add({
    id,
    date: entry.date,
    amountPaise: entry.amountPaise,
    kind,
    categoryId: entry.categoryId,
    payee: '',
    note: entry.note.trim(),
    source: 'cash',
    ...(entry.currency && { currency: entry.currency }),
  });
  return id;
}

export async function updateCash(id: string, entry: CashEntry): Promise<void> {
  checkCashEntry(entry);
  const changed = await db.transactions.where({ id }).filter((t) => (t.kind === 'spend') === Boolean(entry.categoryId)).modify({
    date: entry.date,
    amountPaise: entry.amountPaise,
    categoryId: entry.categoryId,
    note: entry.note.trim(),
  });
  if (changed !== 1) throw new Error('This entry no longer exists');
}

export async function deleteTransaction(id: string): Promise<void> {
  await db.transactions.delete(id);
}

/** What Home opens on: last month, or the newest month with anything in it when last month is empty. */
export async function usualPeriod(): Promise<string> {
  const last = lastMonth();
  if (await db.transactions.where('date').startsWith(`${last}-`).count()) return last;
  const newest = await db.transactions.orderBy('date').last();
  return newest ? monthOf(newest.date) : last;
}

/** `period` is a month, a range of days or everything: see dates.ts. */
export function transactionsIn(period: string): Promise<Transaction[]> {
  if (period === ALL) return db.transactions.toArray();
  const { from, to } = daysOf(period);
  return db.transactions.where('date').between(from, to, true, true).toArray();
}
