import { mdiArrowLeft } from '@mdi/js';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, transactionsIn } from '../db';
import { CategoryIcon, Icon } from '../Icon';
import { dateLabel } from '../lib/dates';
import { formatPaise, worth } from '../lib/money';
import { PaymentList } from '../PaymentRow';
import { PeriodPill } from '../PeriodPill';
import { goBack, paths, replaceWith } from '../router';
import { categoryName } from './Home';

export function CategoryScreen({ month, categoryId }: { month: string; categoryId: string | null }) {
  const data = useLiveQuery(async () => {
    const [transactions, categories] = await Promise.all([
      transactionsIn(month),
      db.categories.toArray(),
    ]);
    return {
      name: categoryName(new Map(categories.map((c) => [c.id, c.name])), categoryId),
      payments: transactions
        .filter((t) => t.kind === 'spend' && t.categoryId === categoryId)
        .sort((a, b) => b.date.localeCompare(a.date)),
    };
  }, [month, categoryId]);

  if (!data) return null;
  const total = data.payments.reduce((sum, t) => sum + worth(t), 0);

  return (
    <main className="screen slide-in">
      <header className="title-bar">
        <button className="icon-button" aria-label="Back" onClick={goBack}>
          <Icon path={mdiArrowLeft} />
        </button>
        <h1>{data.name}</h1>
      </header>
      <div className="pill-line"><PeriodPill period={month} onPick={(m) => replaceWith(paths.category(m, categoryId))} /></div>
      <div className="category-total">
        <CategoryIcon id={categoryId} />
        <p>
          <strong>{formatPaise(total)}</strong>
        </p>
      </div>
      {data.payments.length === 0 && <p className="blank">Nothing here now.</p>}
      {data.payments.length > 0 && (
        <PaymentList payments={data.payments} detail={(t) => dateLabel(t.date) + (t.source === 'cash' ? ', cash' : '')} />
      )}
    </main>
  );
}
