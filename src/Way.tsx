import type { Transaction } from './db';
import { isMoneyIn } from './lib/categorise';
import { formatPaise } from './lib/money';

/** In plain words, which way the money went. */
export const wayOf = (t: Transaction) => (isMoneyIn(t) ? 'Received' : t.kind === 'atm' ? 'Taken out' : 'Paid');

/** An amount that always says whether the money came in or went out. */
export function Way({ t, paise = t.amountPaise }: { t: Transaction; paise?: number }) {
  const received = isMoneyIn(t);
  return (
    <span className={received ? 'way way-in' : 'way'}>
      <strong>{received ? '+' : '−'} {formatPaise(paise)}</strong>
      <small>{wayOf(t)}</small>
    </span>
  );
}
