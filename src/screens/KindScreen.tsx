import { mdiArrowLeft } from '@mdi/js';
import { useLiveQuery } from 'dexie-react-hooks';
import { transactionsIn, type Transaction, type TransactionKind } from '../db';
import { Badge, Icon } from '../Icon';
import { KINDS } from '../kinds';
import { isMoneyIn } from '../lib/categorise';
import { dateLabel } from '../lib/dates';
import { formatPaise, worth } from '../lib/money';
import { PaymentList } from '../PaymentRow';
import { PeriodPill } from '../PeriodPill';
import { goBack, paths, replaceWith } from '../router';
import { Way } from '../Way';

/** The payments behind one line of "Not counted as spent" on Home. */
export function KindScreen({ month, kind }: { month: string; kind: Exclude<TransactionKind, 'spend'> }) {
  const payments = useLiveQuery(
    async () => (await transactionsIn(month)).filter((t) => t.kind === kind).sort((a, b) => b.date.localeCompare(a.date)),
    [month, kind],
  );
  if (!payments) return null;
  const { list, icon, colour } = KINDS[kind];
  const add = (some: Transaction[]) => some.reduce((sum, t) => sum + worth(t), 0);
  const received = add(payments.filter(isMoneyIn));
  const paid = add(payments) - received;
  return (
    <main className="screen slide-in">
      <header className="title-bar">
        <button className="icon-button" aria-label="Back" onClick={goBack}>
          <Icon path={mdiArrowLeft} />
        </button>
        <h1>{list}</h1>
      </header>
      <div className="pill-line"><PeriodPill period={month} onPick={(m) => replaceWith(paths.kind(m, kind))} /></div>
      <div className="category-total">
        <Badge path={icon} colour={colour} />
        <p>
          {/* One total would mix money in with money out. */}
          {paid > 0 && received > 0
            ? <span className="both-ways"><Way received={false} paise={paid} /><Way received paise={received} /></span>
            : <strong>{formatPaise(paid + received)}</strong>}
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
