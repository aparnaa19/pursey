import 'fake-indexeddb/auto';
import { beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, {
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    document: { documentElement: { dataset: {}, style: { setProperty() {} } }, querySelector: () => null },
  });
});

import { bringIn, fromText, takeItems, toText } from '../src/backup';
import { chooseCategory } from '../src/choices';
import { addCash, db } from '../src/db';
import { addFile, addNew, deleteFile, toTransactions, undoUpload } from '../src/importer';
import { withoutGone } from '../src/lib/merge';

type Row = [date: string, direction: 'in' | 'out', rupees: number, description: string];
const bank = (...rows: Row[]) =>
  toTransactions(rows.map(([date, direction, rupees, description]) => ({ date, direction, amountPaise: rupees * 100, description, balancePaise: null })), false);
const gpay = (type: 'paid' | 'received', ref: string, payee: string, rupees: number) =>
  toTransactions([{ date: '2026-11-03', direction: type === 'paid' ? 'out' : 'in', amountPaise: rupees * 100, description: payee, balancePaise: null, gpay: { type, payee, ref, time: '', account: '' } }], false);

const A: Row = ['2026-11-01', 'out', 100, 'POS FAKE SHOP'];
const B: Row = ['2026-11-02', 'out', 200, 'POS TEST BAKERY'];
const C: Row = ['2026-11-03', 'in', 300, 'FAKE SALARY'];
const amounts = async () => (await db.transactions.toArray()).map((t) => t.amountPaise / 100).sort((a, b) => a - b);

beforeEach(async () => { await db.delete(); await db.open(); });

it('deletes a file with its payments, and nothing else', async () => {
  await addCash({ amountPaise: 5000, categoryId: 'food', date: '2026-11-01', note: '' });
  await addFile('good.pdf', bank(A));
  const { fileId } = await addFile('wrong.pdf', bank(B, C));
  expect(await deleteFile(fileId)).toBe(2);
  expect(await amounts()).toEqual([50, 100]);
  expect(await db.files.toArray()).toMatchObject([{ name: 'good.pdf' }]);
  expect(await deleteFile(fileId)).toBe(0);
});

it('keeps payments another file has too, whichever is deleted first', async () => {
  for (const first of [0, 1]) {
    const ids = [(await addFile('a.pdf', bank(A, B))).fileId, (await addFile('b.pdf', bank(B, C))).fileId];
    expect(await deleteFile(ids[first])).toBe(1);
    expect(await amounts()).toEqual(first === 0 ? [200, 300] : [100, 200]);
    expect(await deleteFile(ids[1 - first])).toBe(2);
    expect(await amounts()).toEqual([]);
  }
});

it('lists the same file once, and can add it again after deleting', async () => {
  const first = await addFile('a.pdf', bank(A, B));
  expect(await addFile('a (1).pdf', bank(A, B))).toMatchObject({ added: [], newFile: false, fileId: first.fileId });
  expect(await db.files.count()).toBe(1);
  await deleteFile(first.fileId);
  expect((await addFile('a.pdf', bank(A, B))).added).toHaveLength(2);
});

it('can delete a file from before the list existed, once it is chosen again', async () => {
  await addNew(bank(A, B));
  const { added, fileId } = await addFile('old.pdf', bank(A, B));
  expect(added).toHaveLength(0);
  expect(await deleteFile(fileId)).toBe(2);
});

it('does not list a file with nothing in it', async () => {
  await addFile('empty.pdf', []);
  expect(await db.files.count()).toBe(0);
});

it('undo takes back only what the upload did', async () => {
  const first = await addFile('a.pdf', bank(A));
  await undoUpload([await addFile('a.pdf', bank(A))]);
  expect([await amounts(), await db.files.count()]).toEqual([[100], 1]);
  await undoUpload([await addFile('b.pdf', bank(A, B))]);
  expect([await amounts(), await db.files.count()]).toEqual([[100], 1]);
  await undoUpload([first]);
  expect([await amounts(), await db.files.count()]).toEqual([[], 0]);
});

it('keeps a UPI payment that Google Pay and the bank both have', async () => {
  const g = await addFile('gpay.pdf', gpay('paid', '600000000001', 'TEST PERSON', 70));
  const b = await addFile('bank.pdf', bank(['2026-11-03', 'out', 70, 'UPI/600000000001/DR/TESTP']));
  expect(await deleteFile(g.fileId)).toBe(0);
  expect(await amounts()).toEqual([70]);
  expect(await deleteFile(b.fileId)).toBe(1);
});

it('counts money received again when a wrong file had made it look like a self transfer', async () => {
  const kinds = async () => (await db.transactions.toArray()).map((t) => t.kind);
  for (const mine of [bank(['2026-11-03', 'in', 70, 'UPI/600000000002/CR/TESTP']), gpay('received', '600000000002', 'TEST PERSON', 70)]) {
    const own = await addFile('mine.pdf', mine);
    const wrong = await addFile('theirs.pdf', bank(['2026-11-03', 'out', 70, 'UPI/600000000002/DR/ME'], B));
    expect((await kinds()).filter((k) => k === 'not_spending')).toHaveLength(2);
    await deleteFile(wrong.fileId);
    expect(await kinds()).toEqual(['credit']);
    expect((await db.transactions.toArray())[0].single).toBeUndefined();
    await deleteFile(own.fileId);
  }
});

it('a payment deleted while its category is being chosen stays deleted', async () => {
  const { added, fileId } = await addFile('a.pdf', bank(A));
  await deleteFile(fileId);
  await chooseCategory(added[0], 'food', 'one');
  expect(await db.transactions.count()).toBe(0);
});

it('a deleted file stays deleted after a backup, and the list comes back on a new phone', async () => {
  const wrong = await addFile('wrong.pdf', bank(B));
  await addFile('good.pdf', bank(A));
  const base = await takeItems();
  await deleteFile(wrong.fileId);
  const merged = await bringIn(base, base); // Google still has both files.
  expect(await amounts()).toEqual([100]);
  expect(Object.keys(merged).filter((k) => k.startsWith('x:'))).toHaveLength(2);

  const text = toText(merged);
  await db.delete(); await db.open();
  await bringIn(fromText(text));
  expect(await amounts()).toEqual([100]);
  expect(await db.files.toArray()).toMatchObject([{ name: 'good.pdf' }]);
});

it('one phone deleting a file does not take payments the other phone also has in a new file', async () => {
  const wrong = await addFile('wrong.pdf', bank(A, B));
  const base = await takeItems();
  await deleteFile(wrong.fileId);
  const copy = await bringIn(base, base);
  await db.delete(); await db.open();
  await bringIn(withoutGone(base)); // The other phone, which hasn't heard about it yet.
  await addFile('mine.pdf', bank(B, C));
  await bringIn(copy, base);
  expect(await amounts()).toEqual([200, 300]);
  expect(await db.files.toArray()).toMatchObject([{ name: 'mine.pdf' }]);
});
