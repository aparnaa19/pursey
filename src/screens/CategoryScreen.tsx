import { mdiArrowLeft } from '@mdi/js';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, transactionsInMonth } from '../db';
import { CategoryIcon, Icon } from '../Icon';
import { dateLabel, monthLabel } from '../lib/dates';
import { formatPaise } from '../lib/money';
import { PaymentRow } from '../PaymentRow';
import { goBack } from '../router';
import { categoryName } from './Home';

export function CategoryScreen({ month, categoryId }: { month: string; categoryId: string | null }) {
  const data = useLiveQuery(async () => {
    const [transactions, categories] = await Promise.all([
      transactionsInMonth(month),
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
  const total = data.payments.reduce((sum, t) => sum + t.amountPaise, 0);

  return (
    <main className="screen slide-in">
      <header className="title-bar">
        <button className="icon-button" aria-label="Back" onClick={goBack}>
          <Icon path={mdiArrowLeft} />
        </button>
        <h1>{data.name}</h1>
      </header>
      <div className="category-total">
        <CategoryIcon id={categoryId} />
        <p>
          <strong>{formatPaise(total)}</strong>
          <small>{monthLabel(month)}</small>
        </p>
      </div>
      {data.payments.length === 0 && <p className="blank">Nothing here now.</p>}
      <ul className={data.payments.length ? 'card' : undefined}>
        {data.payments.map((t) => (
          <PaymentRow
            key={t.id}
            t={t}
            detail={dateLabel(t.date) + (t.source === 'cash' ? ', cash' : '')}
          />
        ))}
      </ul>
    </main>
  );
}
