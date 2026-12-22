// Every name, number and amount here is made up.
import { describe, expect, it } from 'vitest';
import { toTransactions } from '../src/importer';
import { kindFrom, payeeFrom } from '../src/lib/payee';
import type { TextItem } from '../src/lib/lines';
import { readStatement } from '../src/lib/statement';

/** [y, x, text] with letters 5 wide, which is close to a real statement. */
const page = (cells: [number, number, string][], n = 1): TextItem[] =>
  cells.map(([y, x, text]) => ({ page: n, y, x, width: text.length * 5, text }));
const right = (y: number, edge: number, text: string): [number, number, string] => [y, edge - text.length * 5, text];

function read(items: TextItem[]) {
  const result = readStatement(items);
  if (!result.ok) throw new Error(result.reason);
  return result;
}

describe('one amount column with a running balance, US style', () => {
  const items = page([
    [10, 400, 'May 14, 2026 through June 11, 2026'],
    [20, 30, '*start*transaction detail'],
    [30, 38, 'DATE'], [30, 80, 'DESCRIPTION'], [30, 432, 'AMOUNT'], [30, 501, 'BALANCE'],
    [44, 87, 'Beginning'], [44, 134, 'Balance'], right(44, 536, '$10.00'),
    [58, 36, '06/05'], [58, 80, 'Zelle Payment From Test Friend Abc1xyz2H93'], right(58, 463, '500.00'), right(58, 536, '510.00'),
    [72, 36, '06/07'], [72, 80, 'Card Purchase Fake Coffee'], right(72, 463, '-9.50'), right(72, 536, '500.50'),
    [86, 87, 'Ending Balance'], right(86, 536, '$500.50'),
    [110, 34, 'The Monthly Service Fee of $15.00 was waived.'],
  ]);
  it('reads month-first dates, direction and balance', () => {
    const r = read(items);
    expect(r.rows).toEqual([
      { date: '2026-06-05', direction: 'in', amountPaise: 50000, description: 'Zelle Payment From Test Friend Abc1xyz2H93', balancePaise: 51000 },
      { date: '2026-06-07', direction: 'out', amountPaise: 950, description: 'Card Purchase Fake Coffee', balancePaise: 50050 },
    ]);
    expect(r).toMatchObject({ unreadable: [], balance: 'matches', isDollars: true, isCard: false });
  });
});

describe('separate withdrawal and deposit columns, Indian style', () => {
  const header: [number, number, string][] = [
    [30, 30, 'S No.'], [30, 60, 'Txn Date'], [30, 130, 'Value Date'], [30, 200, 'Particulars'],
    [30, 380, 'Withdrawal'], [40, 380, 'Amt (INR)'], [30, 450, 'Deposit'], [40, 450, 'Amt (INR)'], [30, 520, 'Balance (INR)'],
  ];
  const items = page([
    [10, 30, 'Statement from 01/06/2026 to 30/06/2026'],
    ...header,
    [60, 30, '1'], [60, 60, '05/06/2026'], [60, 130, '05/06/2026'], [60, 200, 'UPI/412345678901/DR/FAKE'],
    right(60, 430, '1,250.50'), right(60, 580, '98,749.50'),
    [70, 200, 'BAKERY/HDFC/fake@ybl'],
    [90, 30, '2'], [90, 60, '06/06/2026'], [90, 130, '06/06/2026'], [90, 200, 'NEFT CR FAKE SALARY'],
    right(90, 490, '1,00,000.00'), right(90, 580, '1,98,749.50'),
    [110, 30, '3'], [110, 60, '07/06/2026'], [110, 200, 'Something odd'],
    [130, 200, 'Total'], right(130, 430, '1,250.50'),
  ]);
  it('joins two-line descriptions and reads lakhs', () => {
    const r = read(items);
    expect(r.rows).toMatchObject([
      { date: '2026-06-05', direction: 'out', amountPaise: 125050, description: 'UPI/412345678901/DR/FAKE BAKERY/HDFC/fake@ybl' },
      { date: '2026-06-06', direction: 'in', amountPaise: 10000000, description: 'NEFT CR FAKE SALARY' },
    ]);
    expect(r.balance).toBe('matches');
  });
  it('reports a row it cannot read instead of dropping it', () => {
    expect(read(items).unreadable).toEqual(['3 07/06/2026 Something odd']);
  });
  it('carries the columns to a page with no headings', () => {
    const second = page([[60, 60, '08/06/2026'], [60, 200, 'UPI/499999999999/DR/FAKE CAB/SBI'], right(60, 430, '100.00'), right(60, 580, '1,98,649.50')], 2);
    expect(read([...items, ...second]).rows.at(-1)).toMatchObject({ date: '2026-06-08', direction: 'out', amountPaise: 10000 });
  });
  it('says when the balances do not add up', () => {
    const wrong = items.map((i) => (i.text === '1,98,749.50' ? { ...i, text: '1,98,000.00' } : i));
    expect(read(wrong).balance).toBe('differs');
  });
});

it('puts description lines above a row with that row', () => {
  const r = read(page([
    [30, 60, 'Date'], [30, 200, 'Narration'], [30, 400, 'Debit'], [30, 460, 'Credit'], [30, 520, 'Balance'],
    [60, 200, 'first line'], [68, 60, '05-Jun-26'], right(68, 425, '10.00'), right(68, 555, '90.00'), [76, 200, 'last line'],
    [100, 200, 'second first'], [108, 60, '06-Jun-26'], right(108, 425, '20.00'), right(108, 555, '70.00'), [116, 200, 'second last'],
  ]));
  expect(r.rows.map((x) => [x.date, x.description])).toEqual([
    ['2026-06-05', 'first line last line'], ['2026-06-06', 'second first second last'],
  ]);
});

it('reads newest-first statements using the balance', () => {
  const r = read(page([
    [30, 60, 'Date'], [30, 200, 'Description'], [30, 400, 'Amount'], [30, 520, 'Balance'],
    [60, 60, '07 Jun 2026'], [60, 200, 'C'], right(60, 430, '30.00'), right(60, 555, '140.00'),
    [80, 60, '06 Jun 2026'], [80, 200, 'B'], right(80, 430, '60.00'), right(80, 555, '110.00'),
    [100, 60, '05 Jun 2026'], [100, 200, 'A'], right(100, 430, '50.00'), right(100, 555, '170.00'),
  ]));
  expect(r.rows.map((x) => x.direction)).toEqual(['in', 'out']);
  // Nothing shows which way the oldest one went, so it is reported rather than guessed.
  expect(r.unreadable).toHaveLength(1);
});

it('reads a card statement: purchases out, payments and refunds in', () => {
  const r = read(page([
    [10, 30, 'Credit Card Statement  Minimum Amount Due'],
    [30, 60, 'Date'], [30, 200, 'Transaction Details'], [30, 450, 'Amount (Rs)'],
    [60, 60, '05/06/2026'], [60, 200, 'FAKE STORE'], right(60, 490, '500.00'),
    [80, 60, '06/06/2026'], [80, 200, 'PAYMENT RECEIVED'], right(80, 490, '900.00'), [80, 494, 'Cr'],
  ]));
  expect(r.isCard).toBe(true);
  expect(toTransactions(r.rows, true).map((t) => t.kind)).toEqual(['spend', 'not_spending']);
});

it('says why a file cannot be read', () => {
  expect(readStatement([])).toEqual({ ok: false, reason: 'no-text' });
  expect(readStatement(page([[10, 10, 'A long letter from the bank with no list of payments at all']]))).toEqual({ ok: false, reason: 'no-table' });
});

it('gives the same ids for the same file, and keeps two identical rows apart', () => {
  const row = { date: '2026-06-05', direction: 'out' as const, amountPaise: 2000, description: 'FAKE TEA', balancePaise: null };
  const once = toTransactions([row, row], false).map((t) => t.id);
  expect(new Set(once).size).toBe(2);
  expect(toTransactions([row, row], false).map((t) => t.id)).toEqual(once);
});

describe('names and kinds', () => {
  it.each([
    ['Zelle Payment From Test Friend Abc1xyz2H93', 'Test Friend'],
    ['UPI/412345678901/DR/FAKE BAKERY/HDFC/fake@ybl', 'Fake Bakery'],
    ['UPI-FAKE CAFE-FAKECAFE@YBL-HDFC0000123-412345678901-PAYMENT', 'Fake Cafe'],
    ['NEFT CR FAKE SALARY', 'Fake Salary'],
    ['POS 123456XXXXXX1234 FAKE MART', 'Fake Mart'],
    ['Interest', 'Interest'],
  ])('%s -> %s', (text, name) => expect(payeeFrom(text)).toBe(name));

  it.each([
    ['ATM WDL FAKE STREET', 'out', 'atm'],
    ['AMAZON REFUND 123', 'in', 'refund'],
    ['CASHBACK FROM FAKE', 'in', 'cashback'],
    ['CREDIT CARD PAYMENT 1234', 'out', 'not_spending'],
    ['UPI/1/DR/TEST PERSON', 'out', 'spend'],
    ['UPI/1/CR/TEST PERSON', 'in', 'credit'],
  ] as const)('%s is %s %s', (text, way, kind) => expect(kindFrom(text, way, false)).toBe(kind));
});
