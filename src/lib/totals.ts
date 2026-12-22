import type { Transaction } from '../db';
import { worth } from './money';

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
        paid += worth(t);
        byCategory.set(t.categoryId, (byCategory.get(t.categoryId) ?? 0) + worth(t));
        break;
      case 'credit':
        credited += worth(t);
        break;
      case 'refund':
        refunds += worth(t);
        break;
      case 'cashback':
        cashback += worth(t);
        break;
      case 'atm':
        movedToCash += worth(t);
        break;
      case 'not_spending':
        selfTransfers += worth(t);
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
