import { mdiArrowBottomLeft, mdiArrowTopRight } from '@mdi/js';
import type { Transaction } from './db';
import { Icon } from './Icon';
import { isMoneyIn } from './lib/categorise';
import { formatPaise } from './lib/money';

/** For screen readers, which can't see the arrow. */
export const wayOf = (t: Transaction) => (isMoneyIn(t) ? 'received' : 'paid');

/** An amount with a small arrow: out (up and away) or in (down to her). */
export function Way({ received, paise }: { received: boolean; paise: number }) {
  return (
    <strong className={received ? 'way way-in' : 'way'}>
      <Icon path={received ? mdiArrowBottomLeft : mdiArrowTopRight} size={15} />
      <span className="visually-hidden">{received ? 'received ' : 'paid '}</span>
      {formatPaise(paise)}
    </strong>
  );
}
