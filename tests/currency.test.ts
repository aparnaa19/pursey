import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, {
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    document: { documentElement: { dataset: {}, style: { setProperty() {} } }, querySelector: () => null },
  });
});

import { bringIn, fromText, takeItems, toText } from '../src/backup';
import { chooseCategory, refreshSaved } from '../src/choices';
import { addCash, db, updateCash, type Transaction } from '../src/db';
import { addNew, markDollars, toTransactions } from '../src/importer';
import { formatPaise, formatShort, parseAmount, worth } from '../src/lib/money';
import { summarise } from '../src/lib/totals';
import { changeLook, cleanLook, DEFAULT_LOOK, getLook, setLook } from '../src/look';

beforeEach(async () => {
  setLook(DEFAULT_LOOK);
  await Promise.all([db.transactions.clear(), db.rules.clear()]);
});
afterEach(() => setLook(DEFAULT_LOOK));

const rows = [{ date: '2026-06-07', direction: 'out' as const, amountPaise: 1000, description: 'Card Purchase Fake Coffee', balancePaise: 5000 }];
const usd = { amountPaise: 1000, currency: 'usd' as const };
const inr = { amountPaise: 100000 };

describe('showing money', () => {
  it('converts only what is in the other currency', () => {
    changeLook({ rate: 90 });
    expect([worth(inr), worth(usd)]).toEqual([100000, 90000]);
    changeLook({ currency: 'usd' });
    expect([worth(inr), worth(usd)]).toEqual([1111, 1000]);
  });
  it('writes dollars the American way', () => {
    changeLook({ currency: 'usd' });
    expect(['12345600', '-150050', '5'].map((n) => formatPaise(Number(n)))).toEqual(['$123,456', '−$1,500.50', '$0.05']);
    expect([89900, 125000, 2841800, 120000000].map(formatShort)).toEqual(['$899', '$1.3K', '$28K', '$1.2M']);
    expect(formatPaise(12345600, 'inr')).toBe('₹1,23,456');
    expect(parseAmount('$12.50')).toBe(1250);
  });
  it('adds both kinds together', () => {
    changeLook({ rate: 90 });
    const t = (x: object) => ({ id: '', date: '2026-06-07', kind: 'spend', categoryId: 'food', payee: '', note: '', source: 'bank', ...x }) as Transaction;
    expect(summarise([t(inr), t(usd)]).spent).toBe(190000);
  });
  it('ignores a rate that makes no sense', () => {
    for (const rate of [0, -5, 9, 5000, NaN, '90', null]) expect(cleanLook({ rate }).rate).toBeUndefined();
    expect(cleanLook({ currency: 'eur' })).toEqual(DEFAULT_LOOK);
  });
});

describe('saved payments', () => {
  it('never change when the currency does, or when a category is chosen', async () => {
    await addNew(toTransactions(rows, false, true));
    changeLook({ currency: 'usd', rate: 80 });
    changeLook({ currency: undefined });
    const [t] = await db.transactions.toArray();
    await chooseCategory(t, 'food', 'all');
    await chooseCategory({ ...t }, 'travel', 'one');
    await refreshSaved();
    expect(await db.transactions.toArray()).toMatchObject([{ amountPaise: 1000, currency: 'usd', categoryId: 'travel' }]);
  });
  it('puts right a dollar file saved earlier as rupees, once', async () => {
    await addNew(toTransactions(rows, false));
    const again = toTransactions(rows, false, true);
    expect([await markDollars(again), (await addNew(again)).length, await markDollars(again)]).toEqual([1, 0, 0]);
    expect(await db.transactions.toArray()).toMatchObject([{ amountPaise: 1000, currency: 'usd' }]);
  });
  it('leaves rupee files alone', async () => {
    await addNew(toTransactions(rows, false));
    expect(await markDollars(toTransactions(rows, false))).toBe(0);
    expect((await db.transactions.toArray())[0]).not.toHaveProperty('currency');
  });
  it('keep the currency a cash entry was typed in', async () => {
    const entry = { amountPaise: 500, categoryId: 'food', date: '2026-06-07', note: '' };
    const id = await addCash({ ...entry, currency: 'usd' });
    await updateCash(id, { ...entry, amountPaise: 700 });
    expect(await db.transactions.get(id)).toMatchObject({ amountPaise: 700, currency: 'usd' });
  });
});

it('a backup brings the currency back, and an older backup still works', async () => {
  await addCash({ ...usd, categoryId: 'food', date: '2026-06-07', note: '' });
  changeLook({ currency: 'usd', rate: 91 });
  const text = toText(await takeItems());
  setLook(DEFAULT_LOOK);
  await db.transactions.clear();
  await bringIn(fromText(text));
  expect(getLook()).toMatchObject({ currency: 'usd', rate: 91 });
  expect(await db.transactions.toArray()).toMatchObject([usd]);

  const old = JSON.stringify({ app: 'my-spending', version: 2, items: { look: { ...DEFAULT_LOOK, theme: 'mint' } } });
  expect(() => fromText(old)).not.toThrow();
  const damaged = JSON.parse(text);
  for (const item of Object.values<any>(damaged.items)) if (item.source) item.currency = 'xyz';
  expect(() => fromText(JSON.stringify(damaged))).toThrow('damaged');
});
