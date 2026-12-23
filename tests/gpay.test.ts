// The layout follows a real Google Pay statement. Every name, number and amount is made up.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { chooseCategory, refreshSaved } from '../src/choices';
import { db } from '../src/db';
import { addNew, toTransactions } from '../src/importer';
import type { TextItem } from '../src/lib/lines';
import { readStatement } from '../src/lib/statement';
import { summarise } from '../src/lib/totals';

type Payment = [date: string, what: string, amount: string, ref?: string, more?: string];
function statement(payments: Payment[], totals?: [string, string]): TextItem[] {
  const items: TextItem[] = [];
  const put = (page: number, y: number, x: number, text: string) => items.push({ page, y, x, width: text.length * 5, text });
  put(1, 20, 40, 'Transaction statement');
  put(1, 40, 40, 'Transaction statement period');
  if (totals) { put(1, 40, 300, 'Sent'); put(1, 40, 420, 'Received'); }
  put(1, 54, 40, '01 November 2026 - 30 November 2026');
  if (totals) { put(1, 54, 300, totals[0]); put(1, 54, 420, totals[1]); }
  payments.forEach(([date, what, amount, ref, more], i) => {
    const page = 1 + Math.floor(i / 5);
    const y = 100 + (i % 5) * 50;
    if (i % 5 === 0) { put(page, 80, 40, 'Date & time'); put(page, 80, 150, 'Transaction details'); put(page, 80, 500, 'Amount'); put(page, 800, 40, `Page ${page} of 9`); }
    put(page, y, 40, date); put(page, y, 150, what); put(page, y, 500, amount);
    put(page, y + 13, 40, '10:15 AM');
    if (more) put(page, y + 13, 150, more);
    if (ref) put(page, y + (more ? 26 : 13), 150, `UPI Transaction ID: ${ref}`);
    put(page, y + 38, 150, 'Paid by Fake Bank 1234');
  });
  return items;
}
const read = (items: TextItem[]) => {
  const r = readStatement(items);
  if (!r.ok) throw new Error(r.reason);
  return r;
};
const PAYMENTS: Payment[] = [
  ['02 Nov, 2026', 'Paid to FAKE COURIER LIMITED', '₹559.57', '600000000001'],
  ['02 Nov, 2026', 'Received from RELIANCE RETAIL LTD', '₹346.81', '600000000002'],
  ['03 Nov, 2026', 'Paid to TEST PERSON', '₹1,178', '600000000003'],
  ['05 Nov, 2026', 'Received from Test. Friend', '₹10,000', '600000000004'],
  ['05 Nov, 2026', 'Self transfer to Fake Bank 9999', '₹13,000', '600000000005'],
  ['06 Nov, 2026', 'Paid to SWIGGY INSTAMART PRIVATE LIMITED', '₹350', '600000000006'],
  ['06 Nov, 2026', 'Paid to Amazon Pay', '₹79', '600000000007'],
  ['08 Nov, 2026', 'Paid to FAKE ELITE SUPER MARKET', '₹1,569', '600000000008'],
];
const add = async (items: TextItem[]) => { const r = read(items); return addNew(toTransactions(r.rows, r.isCard)); };
const all = () => db.transactions.orderBy('id').toArray();

beforeEach(async () => { await db.delete(); await db.open(); });

describe('reading', () => {
  it('reads every payment, with or without paise', () => {
    const r = read(statement(PAYMENTS));
    expect(r).toMatchObject({ unreadable: [], failed: 0, balance: 'unknown' });
    expect(r.rows.map((x) => [x.date, x.direction, x.amountPaise])).toEqual([
      ['2026-11-02', 'out', 55957], ['2026-11-02', 'in', 34681], ['2026-11-03', 'out', 117800], ['2026-11-05', 'in', 1000000],
      ['2026-11-05', 'out', 1300000], ['2026-11-06', 'out', 35000], ['2026-11-06', 'out', 7900], ['2026-11-08', 'out', 156900],
    ]);
    expect(r.rows[0].gpay).toEqual({ type: 'paid', payee: 'FAKE COURIER LIMITED', ref: '600000000001', time: '10:15 AM', account: 'Paid by Fake Bank 1234' });
  });
  it('checks the totals at the top', () => {
    expect(read(statement(PAYMENTS, ['₹3,735.57', '₹10,346.81'])).balance).toBe('matches');
    expect(read(statement(PAYMENTS, ['₹3,735.57', '₹10,346.80'])).balance).toBe('differs');
  });
  it('joins a name that runs on to the next line', () => {
    const [row] = read(statement([['02 Nov, 2026', 'Paid to A VERY LONG FAKE SHOP', '₹10', '600000000001', 'NAME INDEED']])).rows;
    expect(row.gpay).toMatchObject({ payee: 'A VERY LONG FAKE SHOP NAME INDEED', ref: '600000000001' });
  });
  it('leaves out failed payments and says so', () => {
    const items = statement([PAYMENTS[0], ['04 Nov, 2026', 'Paid to TEST PERSON', '₹500', '600000000009', 'Failed']]);
    expect(read(items)).toMatchObject({ failed: 1, unreadable: [], rows: [{ amountPaise: 55957 }] });
  });
  it('shows a line it does not understand', () => {
    expect(read(statement([PAYMENTS[0], PAYMENTS[1], ['04 Nov, 2026', 'Something new', '₹500']])).unreadable).toEqual(['04 Nov, 2026 Something new ₹500']);
  });
});

describe('saving', () => {
  it('knows spending, refunds, money received and self transfers', async () => {
    await add(statement(PAYMENTS));
    expect((await all()).map((t) => [t.payee, t.kind, t.categoryId])).toEqual([
      ['Fake Courier', 'spend', null], ['Reliance Retail refund', 'refund', null], ['Test Person', 'spend', null], ['Test. Friend', 'credit', null],
      ['Self transfer to Fake Bank 9999', 'not_spending', null], ['Swiggy Instamart', 'spend', 'groceries'], ['Amazon Pay', 'spend', 'shopping'], ['Fake Elite Super Market', 'spend', 'groceries'],
    ]);
    expect(summarise(await all())).toMatchObject({ credited: 1000000, spent: 373557 - 34681 });
  });
  it('adds nothing the second time', async () => {
    expect(await add(statement(PAYMENTS))).toHaveLength(8);
    expect(await add(statement(PAYMENTS))).toHaveLength(0);
  });
  it('keeps two equal payments with different UPI IDs', async () => {
    expect(await add(statement([PAYMENTS[6], ['06 Nov, 2026', 'Paid to Amazon Pay', '₹79', '600000000010']]))).toHaveLength(2);
  });
  it('keeps two equal payments that have no ID', async () => {
    const twice = statement([PAYMENTS[6], PAYMENTS[6]].map((p) => p.slice(0, 3) as Payment));
    expect(await add(twice)).toHaveLength(2);
    expect(await add(twice)).toHaveLength(0);
  });
  it('remembers her choice for a person and keeps it when the app opens', async () => {
    await add(statement(PAYMENTS));
    await chooseCategory((await all())[2], 'home', 'all');
    await refreshSaved();
    expect((await all())[2]).toMatchObject({ payee: 'Test Person', categoryId: 'home' });
    await add(statement([['09 Nov, 2026', 'Paid to TEST PERSON', '₹20', '600000000011']]));
    expect((await db.transactions.where('date').equals('2026-11-09').toArray())[0].categoryId).toBe('home');
  });
});

describe('the same payment in the bank statement', () => {
  const bank = (ref = '600000000006', amount = 35000, direction: 'in' | 'out' = 'out') =>
    toTransactions([{ date: '2026-11-07', direction, amountPaise: amount, description: `UPI/${ref}/DR/SWGYINSTA/HDFC/x@okfake`, balancePaise: null }], false);

  it('counts once when the bank comes second', async () => {
    await add(statement(PAYMENTS));
    expect(await addNew(bank())).toHaveLength(0);
    expect(await db.transactions.count()).toBe(8);
  });
  it('counts once when the bank came first, and takes the clearer name', async () => {
    await addNew(bank());
    expect(await add(statement(PAYMENTS))).toHaveLength(7);
    const same = (await all()).filter((t) => t.amountPaise === 35000);
    expect(same).toMatchObject([{ payee: 'Swiggy Instamart', categoryId: 'groceries', source: 'gpay' }]);
    expect(await addNew(bank())).toHaveLength(0);
    expect(await add(statement(PAYMENTS))).toHaveLength(0);
  });
  it('does not count money moved between her own accounts, whichever file comes first', async () => {
    const arrived = bank('600000000005', 1300000, 'in');
    await add(statement(PAYMENTS));
    expect(await addNew(arrived)).toMatchObject([{ kind: 'not_spending' }]);
    expect(summarise(await all()).credited).toBe(1000000);
    expect(await addNew(arrived)).toHaveLength(0);

    await db.transactions.clear();
    await addNew(arrived);
    expect(summarise(await all()).credited).toBe(1300000);
    await addNew(bank('600000000005', 1300000, 'out'));
    expect(summarise(await all())).toMatchObject({ credited: 0, spent: 0 });
  });
  it('counts a payment once when one file lists its UPI ID twice', async () => {
    const twice: Payment[] = [PAYMENTS[0], PAYMENTS[0], PAYMENTS[2]];
    expect(await add(statement(twice))).toHaveLength(2);
    expect(await all()).toHaveLength(2);
  });
  it('keeps both when the ID, amount or direction is different', async () => {
    await add(statement(PAYMENTS));
    expect(await addNew(bank('699999999999'))).toHaveLength(1);
    expect(await addNew(bank('600000000006', 35001))).toHaveLength(1);
    expect(await addNew(bank('600000000006', 35000, 'in'))).toHaveLength(1);
  });
});
