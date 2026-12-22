import { mdiArrowLeft } from '@mdi/js';
import { useLiveQuery } from 'dexie-react-hooks';
import { transactionsInMonth, type TransactionKind } from '../db';
import { Badge, Icon } from '../Icon';
import { KINDS } from '../kinds';
import { dateLabel, monthLabel } from '../lib/dates';
import { formatPaise } from '../lib/money';
import { PaymentList } from '../PaymentRow';
import { goBack } from '../router';

/** The payments behind one line of "Not counted as spent" on Home. */
export function KindScreen({ month, kind }: { month: string; kind: Exclude<TransactionKind, 'spend'> }) {
  const payments = useLiveQuery(
    async () => (await transactionsInMonth(month)).filter((t) => t.kind === kind).sort((a, b) => b.date.localeCompare(a.date)),
    [month, kind],
  );
  if (!payments) return null;
  const { list, icon, colour } = KINDS[kind];
  return (
    <main className="screen slide-in">
      <header className="title-bar">
        <button className="icon-button" aria-label="Back" onClick={goBack}>
          <Icon path={mdiArrowLeft} />
        </button>
        <h1>{list}</h1>
      </header>
      <div className="category-total">
        <Badge path={icon} colour={colour} />
        <p>
          <strong>{formatPaise(payments.reduce((sum, t) => sum + t.amountPaise, 0))}</strong>
          <small>{monthLabel(month)}</small>
        </p>
      </div>
      {payments.length === 0 ? <p className="blank">Nothing here now.</p> : (
        <>
          <p className="choose-hint">In the wrong place? Tap it to move it.</p>
          <PaymentList payments={payments} detail={(t) => dateLabel(t.date)} />
        </>
      )}
    </main>
  );
}
