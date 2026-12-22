import type { Transaction } from '../db';

export interface CategoryTotal {
  /** null = no category chosen yet. Still counted as spending. */
  categoryId: string | null;
  totalPaise: number;
}

export interface MonthSummary {
  credited: number;
  /** Payments minus refunds and cashback. */
  spent: number;
  /** credited - spent. Below zero means overspent. */
  saved: number;
  refunds: number;
  cashback: number;
  movedToCash: number;
  /** Between her own accounts, or into savings. */
  selfTransfers: number;
  /** Biggest first. */
  categories: CategoryTotal[];
}

export function summarise(transactions: Transaction[]): MonthSummary {
  let credited = 0;
  let paid = 0;
  let refunds = 0;
  let cashback = 0;
  let movedToCash = 0;
  let selfTransfers = 0;
  const byCategory = new Map<string | null, number>();

  for (const t of transactions) {
    switch (t.kind) {
      case 'spend':
        paid += t.amountPaise;
        byCategory.set(t.categoryId, (byCategory.get(t.categoryId) ?? 0) + t.amountPaise);
        break;
      case 'credit':
        credited += t.amountPaise;
        break;
      case 'refund':
        refunds += t.amountPaise;
        break;
      case 'cashback':
        cashback += t.amountPaise;
        break;
      case 'atm':
        movedToCash += t.amountPaise;
        break;
      case 'not_spending':
        selfTransfers += t.amountPaise;
        break;
    }
  }

  const spent = paid - refunds - cashback;
  return {
    credited,
    spent,
    saved: credited - spent,
    refunds,
    cashback,
    movedToCash,
    selfTransfers,
    categories: [...byCategory]
      .map(([categoryId, totalPaise]) => ({ categoryId, totalPaise }))
      .sort((a, b) => b.totalPaise - a.totalPaise),
  };
}
