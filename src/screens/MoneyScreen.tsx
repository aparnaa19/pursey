import { mdiArrowLeft, mdiChevronRight, mdiPlus } from '@mdi/js';
import { useLiveQuery } from 'dexie-react-hooks';
import { transactionsIn } from '../db';
import { Badge, Icon } from '../Icon';
import { ALL, dateLabel, periodLabel } from '../lib/dates';
import { formatPaise } from '../lib/money';
import { summarise } from '../lib/totals';
import { loadMonths, measureAmount, measureLabel, MoneyGraph, type Measure } from '../MoneyGraphs';
import { PaymentList } from '../PaymentRow';
import { PeriodPill } from '../PeriodPill';
import { goBack, paths, replaceWith } from '../router';

const TITLES: Record<Measure, string> = { credited: 'Credited', saved: 'Saved', spent: 'Spent' };

/** What is behind one of the graphs on Home. */
export function MoneyScreen({ what, month }: { what: Measure; month: string }) {
  const data = useLiveQuery(async () => {
    const [months, all] = await Promise.all([loadMonths(month), transactionsIn(month)]);
    return { month, months, all: all.sort((a, b) => b.date.localeCompare(a.date)) };
  }, [month]);
  if (!data) return null;
  const summary = summarise(data.all);

  const kinds = what === 'credited' ? ['credit'] : ['spend', 'refund', 'cashback'];
  const payments = what === 'saved' ? [] : data.all.filter((t) => kinds.includes(t.kind));

  return (
    <main className="screen slide-in">
      <header className="title-bar">
        <button className="icon-button" aria-label="Back" onClick={goBack}>
          <Icon path={mdiArrowLeft} />
        </button>
        <h1>{TITLES[what]}</h1>
      </header>
      <MoneyGraph months={data.months} month={data.month} what={what} onPick={(m) => replaceWith(paths.money(what, m))} />
      <div className="pill-line"><PeriodPill period={data.month} onPick={(m) => replaceWith(paths.money(what, m))} /></div>
      <div className="money-total">
        {what === 'saved' && summary.saved < 0 && 'Overspent by '}
        <strong>{measureAmount(what, summary[what])}</strong>
      </div>

      {what === 'credited' && (
        <a className="card row choose-link" href={paths.addCredit}>
          <Badge path={mdiPlus} colour="#4fae88" />
          <strong className="row-main">Add money received</strong>
          <Icon path={mdiChevronRight} />
        </a>
      )}
      {what === 'saved' ? (
        <section className="card">
          {(['credited', 'spent'] as const).map((part) => (
            <a key={part} className="row" href={paths.money(part, data.month)}>
              <span className="row-main row-line">
                <span>{TITLES[part]}</span>
                <strong>{part === 'spent' && summary.spent > 0 && '− '}{formatPaise(summary[part])}</strong>
              </span>
              <Icon path={mdiChevronRight} />
            </a>
          ))}
          <p className="row row-sum">
            <span className="row-main row-line">
              <span>{measureLabel('saved', summary.saved)}</span>
              <strong>{measureAmount('saved', summary.saved)}</strong>
            </span>
          </p>
        </section>
      ) : payments.length === 0 ? (
        <p className="blank">Nothing {what} {data.month === ALL ? 'yet' : `in ${periodLabel(data.month)}`}.</p>
      ) : (
        <PaymentList payments={payments} icon detail={(t) => dateLabel(t.date) + (t.source === 'cash' ? ', cash' : '')} />
      )}
    </main>
  );
}
