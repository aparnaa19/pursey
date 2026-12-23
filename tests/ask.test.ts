import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES, type Transaction } from '../src/db';
import { ask, type AskData } from '../src/lib/ask';
import { parsePeriod } from '../src/lib/period';

const NOW = '2026-12-22'; // a Tuesday

let n = 0;
const t = (date: string, kind: Transaction['kind'], rupees: number, payee: string, categoryId: string | null = null, source: Transaction['source'] = 'bank'): Transaction => ({
  id: String(n++), date, amountPaise: rupees * 100, kind, categoryId, payee: source === 'cash' ? '' : payee, note: source === 'cash' ? payee : '', source,
});

const data: AskData = {
  now: NOW,
  categories: DEFAULT_CATEGORIES,
  transactions: [
    t('2023-11-23', 'spend', 111, 'Old Cafe', 'food'),
    t('2026-11-23', 'spend', 450, 'Cafe Fake', 'food'),
    t('2026-11-23', 'spend', 50, 'auto ride', 'travel', 'cash'),
    t('2026-11-25', 'spend', 1299, 'Amazon', 'other'),
    t('2026-12-02', 'refund', 1299, 'Amazon refund'),
    t('2026-11-26', 'spend', 2000, 'Myntra', 'clothes'),
    t('2026-11-30', 'refund', 700, 'Myntra refund'),
    t('2026-11-27', 'spend', 300, 'Nykaa', 'beauty'),
    t('2026-12-05', 'spend', 799, 'AMAZON PAY INDIA', 'other'),
    t('2026-12-10', 'credit', 60000, 'Fake Salary'),
    t('2026-12-11', 'spend', 15000, 'Fake Landlord', 'home'),
    t('2026-12-12', 'atm', 2000, 'ATM'),
    t('2026-12-13', 'cashback', 25, 'GPay cashback'),
    t('2026-12-21', 'spend', 80, 'milk', 'groceries', 'cash'),
  ],
};
const say = (q: string) => ask(q, data).text;

describe('the examples asked for', () => {
  it('spending on a day', () => {
    const a = ask('On Thursday, November 23 how much did I spend?', data);
    expect(a.text).toBe('You spent ₹500 on Monday, 23 November 2026, in 2 payments.');
    expect(a.payments).toHaveLength(2);
  });
  it('any Amazon purchase this month', () => {
    expect(say('Is there any Amazon purchase that I made this month?')).toBe(
      'Yes. You spent ₹799 at Amazon this month, in 1 payment. ₹1,299 came back to you.',
    );
  });
  it('refund for a purchase on a date', () => {
    expect(say('Did I get the refund for 25th November purchase?')).toBe(
      'Yes, the full ₹1,299 from Amazon came back on Wednesday, 2 December 2026.',
    );
  });
});

describe('refunds', () => {
  it('is careful when only part came back', () => {
    expect(say('did i get refund for 26 nov order')).toMatch(/^Maybe\. Myntra sent back ₹700/);
  });
  it('says not yet when there is none', () => {
    expect(say('refund for my 27 november purchase?')).toMatch(/^Not yet/);
  });
  it('does not mix up shops', () => {
    expect(say('refund for nykaa order on 27/11')).toMatch(/^Not yet/);
  });
  it('says when there was no purchase that day', () => {
    expect(say('refund for 24 november purchase')).toBe('I can’t see any purchase on Tuesday, 24 November 2026.');
  });
  it('lists refunds in a period', () => {
    expect(say('any refund in november?')).toBe('Yes, ₹700 was refunded in November 2026.');
    expect(say('did amazon refund me')).toBe('Yes, ₹1,299 was refunded from Amazon so far.');
  });
});

describe('other questions', () => {
  it.each([
    ['how much on groceries this month', 'You spent ₹80 on Groceries this month, in 1 payment.'],
    ['how much did I spend yesterday', 'You spent ₹80 yesterday, in 1 payment.'],
    ['how much did i spend today', 'You spent nothing today.'],
    ['how much on food in 2023', 'You spent ₹111 on Food & eating out in 2023, in 1 payment.'],
    ['how much was credited this month', '₹60,000 was credited this month.'],
    ['did I get any cashback', 'You got ₹25 cashback so far.'],
    ['how much from atm this month', 'You took out ₹2,000 from the ATM this month.'],
    ['what was my biggest expense this month', 'Your biggest payment this month was ₹15,000.'],
    ['where did I spend the most this month?', 'Most of it went on Home & rent: ₹15,000 this month.'],
    ['how much did I spend in cash on 23 nov', 'You spent ₹50 in cash on Monday, 23 November 2026, in 1 payment.'],
    ['how much did I save in november', 'You overspent by ₹3,399 in November 2026. ₹0 came in and ₹3,399 was spent.'],
  ])('%s', (q, a) => expect(say(q)).toBe(a));

  it('matches Spent on Home, with refunds taken off', () => {
    expect(say('how much did I spend this month')).toBe('You spent ₹14,555 this month, after ₹1,324 in refunds and cashback.');
  });
  it('says so when a shop is unknown', () => {
    expect(say('did I buy anything from Zara?')).toBe('I can’t find “zara” in anything you’ve added so far.');
  });
  it('says no plainly', () => {
    expect(say('did I buy anything from Nykaa this month?')).toBe('No. You spent nothing at Nykaa this month.');
    expect(say('did i get a refund for november')).toBe('Yes, ₹700 was refunded in November 2026.');
  });
  it('asks again rather than guessing', () => {
    for (const q of ['hello', 'what is the weather today', '???', '']) expect(say(q)).toMatch(/^I didn’t get that/);
  });
  it('explains dates it cannot use', () => {
    expect(say('how much did I spend on 31 november')).toMatch(/doesn’t exist/);
    expect(say('how much did I spend on 25 december 2026')).toMatch(/hasn’t happened yet/);
  });
  it('follows on from the last question', () => {
    const first = ask('how much on food this month', data);
    expect(ask('and in november?', data, first.query).text).toBe('You spent ₹450 on Food & eating out in November 2026, in 1 payment.');
  });
});

describe('parsePeriod', () => {
  it.each([
    ['23 november', '2026-11-23', '2026-11-23'],
    ['november 23rd 2023', '2023-11-23', '2023-11-23'],
    ['03/04/2026', '2026-04-03', '2026-04-03'],
    ['25 dec', '2025-12-25', '2025-12-25'],
    ['29 feb', '2024-02-29', '2024-02-29'],
    ['on friday', '2026-12-18', '2026-12-18'],
    ['tuesday', '2026-12-22', '2026-12-22'],
    ['last tuesday', '2026-12-15', '2026-12-15'],
    ['on the 5th', '2026-12-05', '2026-12-05'],
    ['last month', '2026-11-01', '2026-11-30'],
    ['this week', '2026-12-20', '2026-12-26'],
    ['last 7 days', '2026-12-16', '2026-12-22'],
    ['last 3 months', '2026-10-01', '2026-12-22'],
    ['in may', '2026-05-01', '2026-05-31'],
    ['november 2025', '2025-11-01', '2025-11-30'],
    ['from 1 nov to 10 nov', '2026-11-01', '2026-11-10'],
    ['last year', '2025-01-01', '2025-12-31'],
  ])('%s', (text, from, to) => expect(parsePeriod(text, NOW).period).toMatchObject({ from, to }));

  it('does not read "may" as a month on its own', () => {
    expect(parsePeriod('may i see amazon', NOW).period).toBeNull();
  });
});

it('knows the Shopping category, and still answers when it is gone', () => {
  const bought = [...data.transactions, t('2026-12-06', 'spend', 640, 'Fake Store', 'shopping')];
  expect(ask('how much did I spend on shopping this month', { ...data, transactions: bought }).text).toContain('₹640');
  const without = data.categories.filter((c) => c.id !== 'shopping');
  expect(ask('how much shopping did I do this month', { ...data, categories: without }).text).toMatch(/^You spent/);
});
