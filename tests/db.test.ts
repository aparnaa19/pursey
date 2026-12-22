import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, expect, it } from 'vitest';
import { addCash, db, deleteTransaction, transactionsInMonth, updateCash } from '../src/db';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

const entry = { amountPaise: 2000, categoryId: 'groceries', date: '2026-12-22', note: ' milk ' };

it('starts with the 12 categories in order', async () => {
  const names = (await db.categories.orderBy('order').toArray()).map((c) => c.name);
  expect(names).toHaveLength(12);
  expect(names[0]).toBe('Food & eating out');
  expect(names.slice(10)).toEqual(['Miscellaneous', 'Other']);
});

it('saves a cash entry and keeps it after reopening', async () => {
  const id = await addCash(entry);
  db.close();
  await db.open();
  expect(await db.transactions.get(id)).toEqual({
    id, date: '2026-12-22', amountPaise: 2000, kind: 'spend', categoryId: 'groceries',
    payee: '', note: 'milk', source: 'cash',
  });
});

it('keeps two identical cash entries, since both can be real', async () => {
  await addCash(entry);
  await addCash(entry);
  expect(await db.transactions.count()).toBe(2);
});

it('edits and deletes', async () => {
  const id = await addCash(entry);
  await updateCash(id, { ...entry, amountPaise: 3550 });
  expect((await db.transactions.get(id))?.amountPaise).toBe(3550);
  await deleteTransaction(id);
  expect(await db.transactions.count()).toBe(0);
  await expect(updateCash(id, entry)).rejects.toThrow();
});

it('finds only the chosen month', async () => {
  for (const date of ['2026-11-30', '2026-12-01', '2026-12-31', '2027-01-01']) {
    await addCash({ ...entry, date });
  }
  expect((await transactionsInMonth('2026-12')).map((t) => t.date)).toEqual(['2026-12-01', '2026-12-31']);
});

it('refuses bad entries', async () => {
  await expect(addCash({ ...entry, amountPaise: 0 })).rejects.toThrow();
  await expect(addCash({ ...entry, amountPaise: 10.5 })).rejects.toThrow();
  await expect(addCash({ ...entry, date: '2026-02-30' })).rejects.toThrow();
  await expect(addCash({ ...entry, categoryId: '' })).rejects.toThrow();
  expect(await db.transactions.count()).toBe(0);
});

it('keeps everything when an older phone gets Miscellaneous', async () => {
  await db.delete();
  const old = new Dexie('my-spending');
  old.version(1).stores({ transactions: 'id, date', categories: 'id, order' });
  old.version(2).stores({ rules: 'key' });
  await old.table('categories').bulkAdd([{ id: 'gifts', name: 'My gifts', order: 9 }, { id: 'other', name: 'Other', order: 10 }]);
  await old.table('transactions').add({ id: 'x', date: '2026-12-01', amountPaise: 100, kind: 'spend', categoryId: 'gifts', payee: '', note: '', source: 'cash' });
  await old.table('transactions').add({ id: 'demo-3', date: '2026-12-01', amountPaise: 100, kind: 'spend', categoryId: null, payee: 'Test Rent', note: '', source: 'bank' });
  await old.table('rules').add({ key: 'name:fake', name: 'Fake', categoryId: 'gifts' });
  old.close();

  await db.open();
  expect((await db.categories.orderBy('order').toArray()).map((c) => c.name)).toEqual(['My gifts', 'Miscellaneous', 'Other']);
  // Her own entry stays; the made-up one from testing goes.
  expect((await db.transactions.toArray()).map((t) => t.id)).toEqual(['x']);
  expect(await db.rules.count()).toBe(1);
});

it('adds money received without a category, and keeps it money received', async () => {
  const id = await addCash({ amountPaise: 90000, categoryId: null, date: '2026-12-22', note: 'Salary' }, 'credit');
  expect(await db.transactions.get(id)).toMatchObject({ kind: 'credit', categoryId: null, source: 'cash' });
  await updateCash(id, { amountPaise: 80000, categoryId: null, date: '2026-12-22', note: 'Salary' });
  await expect(updateCash(id, { amountPaise: 1, categoryId: 'food', date: '2026-12-22', note: '' })).rejects.toThrow();
  expect(await db.transactions.get(id)).toMatchObject({ kind: 'credit', amountPaise: 80000 });
});
