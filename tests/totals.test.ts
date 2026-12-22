import { describe, expect, it } from 'vitest';
import type { Transaction } from '../src/db';
import { summarise } from '../src/lib/totals';

let n = 0;
const t = (
  kind: Transaction['kind'],
  amountPaise: number,
  categoryId: string | null = null,
): Transaction => ({
  id: String(n++), date: '2026-12-01', amountPaise, kind, categoryId, payee: '', note: '', source: 'bank',
});

describe('summarise', () => {
  it('is all zero for an empty month', () => {
    expect(summarise([])).toEqual({
      credited: 0, spent: 0, saved: 0, refunds: 0, cashback: 0, movedToCash: 0, selfTransfers: 0, categories: [],
    });
  });

  it('works out saved and sorts categories biggest first', () => {
    const s = summarise([
      t('credit', 100000), t('spend', 1000, 'food'), t('spend', 5000, 'travel'), t('spend', 2000, 'food'),
    ]);
    expect(s).toMatchObject({ credited: 100000, spent: 8000, saved: 92000 });
    expect(s.categories).toEqual([
      { categoryId: 'travel', totalPaise: 5000 },
      { categoryId: 'food', totalPaise: 3000 },
    ]);
  });

  it('goes below zero when overspent', () => {
    expect(summarise([t('credit', 1000), t('spend', 1500, 'food')]).saved).toBe(-500);
  });

  it('counts payments that have no category yet', () => {
    const s = summarise([t('spend', 700)]);
    expect(s.spent).toBe(700);
    expect(s.categories).toEqual([{ categoryId: null, totalPaise: 700 }]);
  });

  it('takes refunds and cashback off spending, not onto credited', () => {
    const s = summarise([t('spend', 100000, 'other'), t('refund', 40000), t('cashback', 500)]);
    expect(s).toMatchObject({ credited: 0, spent: 59500, refunds: 40000, cashback: 500 });
  });

  it('leaves ATM withdrawals and own transfers out of spending', () => {
    const s = summarise([t('atm', 200000), t('not_spending', 500000)]);
    expect(s).toMatchObject({ spent: 0, credited: 0, saved: 0, movedToCash: 200000, selfTransfers: 500000, categories: [] });
  });
});
