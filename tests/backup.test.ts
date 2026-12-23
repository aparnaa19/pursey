import 'fake-indexeddb/auto';
import { beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, {
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    document: { documentElement: { dataset: {}, style: { setProperty() {} } }, querySelector: () => null },
  });
});

// A pretend Google Drive with one private file per Gmail.
const drive = vi.hoisted(() => ({ file: null as null | { id: string; text: string }, saves: 0, broken: false, name: '' }));
vi.mock('../src/google', () => ({
  googleReady: true,
  signedIn: () => true,
  signIn: async () => {},
  signOut: () => {},
  GoogleProblem: class extends Error {},
  whoIsIt: async () => ({ email: 'fake@example.com', name: drive.name }),
  findCopy: async () => drive.file && { ...drive.file },
  saveCopy: async (text: string, id?: string) => {
    if (drive.broken) throw new Error('no internet');
    drive.saves++;
    drive.file = { id: id ?? `file-${drive.saves}`, text };
    return drive.file.id;
  },
}));

import { logIn, logOut } from '../src/account';
import { bringIn, fromText, takeItems, toText } from '../src/backup';
import { addCategory, deleteCategory } from '../src/categories';
import { addCash, db, deleteTransaction, updateCash } from '../src/db';
import { changeLook, DEFAULT_LOOK, getLook } from '../src/look';
import { needsSaving, syncNow } from '../src/sync';

const cash = (note: string, categoryId = 'food') => addCash({ amountPaise: 5000, categoryId, date: '2026-12-20', note });
const notes = async () => (await db.transactions.toArray()).map((t) => t.note).sort();

/** Swap this phone for another; returns a way to swap back. */
async function newPhone() {
  const tables = db.tables.map((t) => t.name);
  const before = await Promise.all(tables.map((t) => db.table(t).toArray()));
  const look = getLook();
  await db.delete();
  await db.open();
  changeLook(DEFAULT_LOOK);
  return async () => {
    await Promise.all(tables.map((t) => db.table(t).clear()));
    await Promise.all(tables.map((t, i) => db.table(t).bulkPut(before[i])));
    changeLook(look);
  };
}

beforeEach(async () => {
  Object.assign(drive, { file: null, saves: 0, broken: false, name: '' });
  await db.delete();
  await db.open();
  changeLook(DEFAULT_LOOK);
});

it('brings everything back on a new phone', async () => {
  const target = await addCategory({ name: 'Target', icon: 'star', colour: '#e5649a' });
  await cash('bag', target);
  await deleteCategory('travel');
  await db.rules.put({ key: 'name:fake', name: 'Fake', categoryId: target });
  changeLook({ theme: 'mint' });
  expect((await syncNow()).found).toBe(false);
  const old = await takeItems();

  await newPhone();
  expect(await syncNow()).toEqual({ found: true, payments: 1 });
  expect(await takeItems()).toEqual(old);
  expect(getLook().theme).toBe('mint');
  expect(await db.categories.get('travel')).toBeUndefined();
  expect(drive.saves).toBe(1); // nothing new, so nothing uploaded
});

it('never lets an empty new phone wipe the copy', async () => {
  await cash('rent');
  await syncNow();
  await newPhone();
  await syncNow();
  expect(drive.file!.text).toContain('rent');
  expect(await notes()).toEqual(['rent']);
});

it('keeps what was already added on the new phone', async () => {
  await cash('old phone');
  await syncNow();
  await newPhone();
  await cash('new phone');
  await syncNow();
  expect(await notes()).toEqual(['new phone', 'old phone']);
});

it('combines changes from two phones, and deleted payments stay deleted', async () => {
  const gone = await cash('mistake');
  const edited = await cash('tea');
  await syncNow();
  const backToOld = await newPhone();
  await syncNow();
  await deleteTransaction(gone);
  await cash('from new');
  await syncNow();

  await backToOld();
  await updateCash(edited, { amountPaise: 900, categoryId: 'food', date: '2026-12-20', note: 'coffee' });
  await syncNow();
  expect(await notes()).toEqual(['coffee', 'from new']);
});

it('moves payments to Other if the other phone deleted their category', async () => {
  const pets = await addCategory({ name: 'Pets', icon: 'paw', colour: '#3fae9f' });
  await syncNow();
  const backToOld = await newPhone();
  await syncNow();
  await deleteCategory(pets);
  await syncNow();
  await backToOld();
  await cash('dog food', pets);
  await syncNow();
  expect((await db.transactions.toArray())[0].categoryId).toBe('other');
});

it('never deletes payments because Google hands back an older copy', async () => {
  await cash('first');
  await syncNow();
  const older = { ...drive.file! };
  await cash('second');
  await syncNow();
  const newest = { ...drive.file! };
  drive.file = { ...older };
  await cash('third');
  await expect(syncNow()).rejects.toThrow(/catching up/);
  expect(await notes()).toEqual(['first', 'second', 'third']);
  expect(await needsSaving()).toBe(true);
  drive.file = newest;
  await syncNow();
  expect(await notes()).toEqual(['first', 'second', 'third']);
});

it('keeps a payment the copy is missing, unless the copy says it was deleted', async () => {
  const id = await cash('mine');
  await syncNow();
  const copy = JSON.parse(drive.file!.text);
  delete copy.items[`t:${id}`];
  drive.file!.text = JSON.stringify(copy);
  await syncNow();
  expect(await notes()).toEqual(['mine']);
  expect(drive.file!.text).toContain('mine');
});

it('can add something again after deleting it', async () => {
  const id = await cash('again');
  await syncNow();
  const t = (await db.transactions.get(id))!;
  await deleteTransaction(id);
  await syncNow();
  expect(drive.file!.text).not.toContain('again');
  expect(await needsSaving()).toBe(false);
  await db.transactions.add(t);
  await syncNow();
  await newPhone();
  await syncNow();
  expect(await notes()).toEqual(['again']);
});

it('does not delete anything when she switches to another Gmail', async () => {
  await cash('mine');
  await syncNow();
  drive.file = { id: 'someone-else', text: toText({ 'c:other': { id: 'other', name: 'Other', order: 11 } }) };
  await syncNow();
  expect(await notes()).toEqual(['mine']);
});

it('logs out and back in without losing anything', async () => {
  const pets = await addCategory({ name: 'Pets', icon: 'paw', colour: '#3fae9f' });
  await logIn();
  await cash('added after the last save', pets);
  changeLook({ theme: 'sky' });
  const before = await takeItems();
  await logOut();
  expect(await db.transactions.count()).toBe(0);
  expect(await db.categories.count()).toBe(13);
  expect(await db.sync.count()).toBe(0);
  expect(await logIn()).toBe('Welcome back! 1 payment here');
  expect(await takeItems()).toEqual(before);
});

it('stays logged in and keeps everything if it cannot save before logging out', async () => {
  await logIn();
  await cash('not saved yet');
  drive.broken = true;
  await expect(logOut()).rejects.toThrow();
  expect(await notes()).toEqual(['not saved yet']);
  expect(await db.sync.count()).toBe(1);
});

it('does not mix two people who log in on the same phone', async () => {
  await logIn();
  await cash('first person');
  await logOut();
  const first = drive.file;
  drive.file = null;
  expect(await logIn()).toBe('You’re all set!');
  expect(drive.file!.text).not.toContain('first person');
  expect(first!.text).toContain('first person');
});

it('still knows it needs saving when an upload fails', async () => {
  await syncNow();
  await cash('later');
  drive.broken = true;
  await expect(syncNow()).rejects.toThrow();
  expect(await needsSaving()).toBe(true);
  drive.broken = false;
  await syncNow();
  expect(await needsSaving()).toBe(false);
});

it('refuses wrong or damaged files without changing anything', async () => {
  await cash('safe');
  const good = JSON.parse(toText(await takeItems()));
  const key = Object.keys(good.items).find((k) => k.startsWith('t:'))!;
  for (const bad of ['', 'hello', '[]', '{"items":{}}', JSON.stringify({ ...good, version: 99 }),
    JSON.stringify({ ...good, items: { [key]: { ...good.items[key], amountPaise: 1.5 } } }),
    JSON.stringify({ ...good, items: { [key]: { ...good.items[key], date: '2026-02-31' } } }),
    JSON.stringify({ ...good, items: { 'x:1': {} } })]) {
    expect(() => fromText(bad)).toThrow();
  }
  await bringIn(fromText(JSON.stringify(good)));
  expect(await notes()).toEqual(['safe']);
});

it('replaces an unreadable copy with nothing: it stops instead', async () => {
  drive.file = { id: 'f', text: '{"half' };
  await cash('here');
  await expect(syncNow()).rejects.toThrow();
  expect(drive.file.text).toBe('{"half');
});

it('greets her by the name on her Google account, until she types another', async () => {
  changeLook({ name: undefined });
  drive.name = 'Test Q Person';
  await logIn();
  expect(getLook().name).toBe('Test');
  expect(await needsSaving()).toBe(false);
  changeLook({ name: 'Tess' });
  await syncNow();
  expect(getLook().name).toBe('Tess');
  await logOut();
  expect(getLook().name).toBeUndefined(); // The next person on this phone isn't called Tess.
  await logIn();
  expect(getLook().name).toBe('Tess');
});

it('does not end up with two Shopping categories', async () => {
  const other = await newPhone();
  await db.categories.delete('shopping');
  const own = await addCategory({ name: 'Shopping', icon: 'bag', colour: '#3fae9f' });
  const copy = await takeItems();
  await other();
  await bringIn(copy);
  expect((await db.categories.toArray()).filter((c) => c.name === 'Shopping').map((c) => c.id)).toEqual([own]);

  await db.categories.add({ id: 'shopping', name: 'Shopping', order: 3.5 });
  await cash('in use', 'shopping');
  await bringIn(copy);
  expect((await db.categories.toArray()).filter((c) => c.name === 'Shopping')).toHaveLength(2); // Never drops one with payments in it.
});
