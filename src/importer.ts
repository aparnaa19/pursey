import { categorise } from './choices';
import { isMoneyIn, isShop } from './lib/categorise';
import type { GpayDetails } from './lib/gpay';
import { db, type Transaction, type TransactionKind, type UploadedFile } from './db';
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

const SELF = 'Self transfer to ';

const gpayKind = (name: string, received: boolean): TransactionKind =>
  !received ? 'spend'
  : /cash ?back|google pay|\brewards?\b/i.test(name) ? 'cashback'
  : isShop(name) ? 'refund'
  : 'credit';

function fromGpay(row: StatementRow, { type, payee, ref, time, account }: GpayDetails, seen: Map<string, number>): Transaction {
  let id = `gpay|${ref}|${row.direction}|${row.amountPaise}`;
  if (!ref) {
    const key = ['gpay', row.date, time, row.direction, row.amountPaise, payee.toLowerCase()].join('|');
    const copy = (seen.get(key) ?? 0) + 1;
    seen.set(key, copy);
    id = `${key}|${copy}`;
  }
  const name = gpayName(payee);
  const kind = type === 'self' ? 'not_spending' : gpayKind(name, type !== 'paid');
  return {
    id,
    date: row.date,
    amountPaise: row.amountPaise,
    kind,
    categoryId: null,
    payee: type === 'self' ? SELF + name : kind === 'refund' ? `${name} refund` : name,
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

export interface Upload {
  /** What this file added. */
  added: Transaction[];
  /** How many were saved as rupees by an earlier version and are now dollars. */
  corrected: number;
  /** Its entry in the list of files. Empty when there was nothing in it to add. */
  fileId: string;
  /** False when the same file was already in the list. */
  newFile: boolean;
}

const everything = [db.transactions, db.files, db.rules, db.categories];

/** Adds a file's payments and remembers which file they came from. */
export function addFile(name: string, transactions: Transaction[]): Promise<Upload> {
  return db.transaction('rw', everything, async () => {
    const corrected = await markDollars(transactions);
    const added = await addNew(transactions);
    if (transactions.length === 0) return { added, corrected, fileId: '', newFile: false };
    // A payment may already have been saved from another file, under that file's id.
    const saved = await db.transactions.toArray();
    const known = new Set(saved.map((t) => t.id));
    const byPayment = new Map(saved.filter((t) => t.source !== 'cash').map((t) => [upiPayment(t), t.id]));
    const ids = [...new Set(transactions.map((t) => (known.has(t.id) ? t.id : byPayment.get(upiPayment(t))!)))];
    // From the file's own rows: a bank file and a Google Pay file can hold the same payments and still be two files.
    const fileId = shortCode(transactions.map((t) => t.id).sort().join('\n'));
    const newFile = !(await db.files.get(fileId));
    await db.files.put({ id: fileId, name, at: Date.now(), ids });
    return { added, corrected, fileId, newFile };
  });
}

/** Takes back what an upload just did. */
export function undoUpload(uploads: Pick<Upload, 'added' | 'fileId' | 'newFile'>[]): Promise<void> {
  return db.transaction('rw', everything, async () => {
    await removePayments(uploads.flatMap((u) => u.added.map((t) => t.id)));
    await db.files.bulkDelete(uploads.filter((u) => u.newFile).map((u) => u.fileId));
  });
}

/** Payments that only this file has. The others stay when it is deleted. */
export function onlyIn(file: UploadedFile, files: UploadedFile[]): string[] {
  const elsewhere = new Set(files.filter((f) => f.id !== file.id).flatMap((f) => f.ids));
  return file.ids.filter((id) => !elsewhere.has(id));
}

/** Deletes a file and the payments that came only from it. Says how many payments went. */
export function deleteFile(id: string): Promise<number> {
  return db.transaction('rw', everything, async () => {
    const files = await db.files.toArray();
    const file = files.find((f) => f.id === id);
    if (!file) return 0;
    await db.files.delete(id);
    return removePayments(onlyIn(file, files));
  });
}

async function removePayments(ids: string[]): Promise<number> {
  const gone = (await db.transactions.bulkGet(ids)).filter((t) => t !== undefined);
  await db.transactions.bulkDelete(ids);
  // A payment whose other half was in this file was taken for a self transfer. Now it is an ordinary payment again.
  const halves = new Set(gone.map((t) => upiPayment(t, 'other-side')).filter((key) => key !== null));
  if (halves.size > 0) {
    const left = await db.transactions.filter((t) => t.single === true && t.kind === 'not_spending' && halves.has(upiPayment(t) ?? '')).toArray();
    await db.transactions.bulkPut(await categorise(left.map(({ single: _, ...t }) => ({ ...t, kind: firstKind(t) }))));
  }
  return gone.length;
}

function firstKind(t: Transaction): TransactionKind {
  if (t.source !== 'gpay') return kindFrom(t.note, isMoneyIn(t) ? 'in' : 'out', t.source === 'card');
  return t.payee.startsWith(SELF) ? 'not_spending' : gpayKind(t.payee, isMoneyIn(t));
}

/** The same text always gives the same code. */
function shortCode(text: string): string {
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 2654435761);
    b = Math.imul(b ^ text.charCodeAt(i), 1597334677);
  }
  return [a, b].map((n) => (n >>> 0).toString(36)).join('-');
}
