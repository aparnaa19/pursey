import { mdiClose, mdiPlus } from '@mdi/js';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState } from 'react';
import { Calendar, calendarStart } from '../Calendar';
import { db, type Transaction } from '../db';
import { Icon } from '../Icon';
import { longDateLabel, monthLabel, monthOf, monthsBetween, today } from '../lib/dates';
import { formatPaise } from '../lib/money';
import { summarise } from '../lib/totals';
import { KINDS } from '../kinds';
import { PaymentRow } from '../PaymentRow';
import { goBack, paths, replaceWith } from '../router';
import { categoryName } from './Home';

export function CalendarScreen({ month, day }: { month: string; day: string | null }) {
  const [view, setView] = useState<'days' | 'months'>('days');
  const dates = useLiveQuery(
    async () => (await db.transactions.orderBy('date').uniqueKeys()) as string[],
  );

  if (!dates) return null;
  const from = calendarStart(dates[0]);

  return (
    <main className="calendar-screen slide-up">
      <header className="title-bar">
        <button className="icon-button" aria-label="Close" onClick={goBack}>
          <Icon path={mdiClose} />
        </button>
        <h1 className="visually-hidden">Calendar</h1>
        <div className="segments">
          {(['days', 'months'] as const).map((v) => (
            <label key={v}>
              <input type="radio" name="view" checked={view === v} onChange={() => setView(v)} />
              <span>{v === 'days' ? 'Days' : 'Months'}</span>
            </label>
          ))}
        </div>
        <span className="icon-button" />
      </header>
      {view === 'days' ? (
        <>
          <Calendar
            from={from}
            showMonth={month}
            selected={day}
            marked={new Set(dates)}
            onPick={(date) => replaceWith(paths.calendar(monthOf(date), date))}
          />
          <DayPanel day={day} />
        </>
      ) : (
        <Months from={from} selected={month} />
      )}
    </main>
  );
}

function DayPanel({ day }: { day: string | null }) {
  const data = useLiveQuery(async () => {
    if (!day) return null;
    const [payments, categories] = await Promise.all([
      db.transactions.where({ date: day }).toArray(),
      db.categories.toArray(),
    ]);
    return { day, payments, names: new Map(categories.map((c) => [c.id, c.name])) };
  }, [day]);

  if (!day) return <p className="day-panel day-panel-hint">Tap a day to see it</p>;

  const payments = data?.day === day ? data.payments : [];
  const detail = (t: Transaction) =>
    t.kind === 'spend' ? categoryName(data!.names, t.categoryId) : KINDS[t.kind].label;

  return (
    <section className="day-panel" aria-live="polite">
      <header>
        <h2>
          {day === today() ? 'Today' : longDateLabel(day)}
          <small>
            {payments.length > 0
              ? `Spent ${formatPaise(summarise(payments).spent)}`
              : 'Nothing on this day'}
          </small>
        </h2>
        <a className="add-day" href={paths.cashOn(day)} aria-label="Add cash on this day">
          <Icon path={mdiPlus} />
        </a>
      </header>
      {payments.length > 0 && (
        <ul>
          {payments.map((t) => (
            <PaymentRow key={t.id} t={t} detail={detail(t)} icon />
          ))}
        </ul>
      )}
    </section>
  );
}

function Months({ from, selected }: { from: string; selected: string }) {
  const scroller = useRef<HTMLDivElement>(null);
  const spent = useLiveQuery(async () => {
    const byMonth = groupBy(await db.transactions.toArray(), (t) => monthOf(t.date));
    return new Map([...byMonth].map(([m, list]) => [m, summarise(list).spent]));
  });

  const ready = spent !== undefined;
  useEffect(() => {
    const target = scroller.current?.querySelector<HTMLElement>('[aria-current]')?.closest('section');
    if (target && scroller.current) scroller.current.scrollTop = target.offsetTop;
  }, [ready]);

  if (!spent) return null;
  const thisMonth = monthOf(today());
  const years = groupBy(monthsBetween(from, `${thisMonth.slice(0, 4)}-12`), (m) => m.slice(0, 4));

  return (
    <div className="years" ref={scroller}>
      <button className="button button-soft all-months" onClick={() => replaceWith(paths.home())}>All months together</button>
      {[...years].map(([year, months]) => (
        <section key={year}>
          <h2>{year}</h2>
          <div className="months">
            {months.map((m) => (
              <button
                key={m}
                disabled={m > thisMonth}
                aria-current={m === selected || undefined}
                onClick={() => replaceWith(paths.home(m))}
              >
                {monthLabel(m).slice(0, 3)}
                {spent.has(m) && <small>{formatPaise(spent.get(m)!)}</small>}
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

// Map.groupBy is missing on iPhones older than iOS 17.4.
function groupBy<T>(items: T[], keyOf: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = groups.get(keyOf(item));
    if (group) group.push(item);
    else groups.set(keyOf(item), [item]);
  }
  return groups;
}
