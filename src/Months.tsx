import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef } from 'react';
import { db } from './db';
import { ALL, monthLabel, monthOf, monthsBetween, today } from './lib/dates';
import { formatPaise } from './lib/money';
import { summarise } from './lib/totals';

/** Every month by year, with what was spent. */
export function Months({ from, selected, onPick }: { from: string; selected: string; onPick: (period: string) => void }) {
  const scroller = useRef<HTMLDivElement>(null);
  const spent = useLiveQuery(async () => {
    const byMonth = groupBy(await db.transactions.toArray(), (t) => monthOf(t.date));
    return new Map([...byMonth].map(([m, list]) => [m, summarise(list).spent]));
  });

  const ready = spent !== undefined;
  useEffect(() => {
    // The year of the chosen month, or else the newest.
    const target = scroller.current?.querySelector('[aria-current]')?.closest('section') ?? scroller.current?.querySelector<HTMLElement>('section:last-of-type');
    if (target && scroller.current) scroller.current.scrollTop = target.offsetTop;
  }, [ready]);

  if (!spent) return null;
  const thisMonth = monthOf(today());
  const years = groupBy(monthsBetween(from, `${thisMonth.slice(0, 4)}-12`), (m) => m.slice(0, 4));

  return (
    <div className="years" ref={scroller}>
      <button className="button button-soft all-months" onClick={() => onPick(ALL)}>All months together</button>
      {[...years].map(([year, months]) => (
        <section key={year}>
          <h2>{year}</h2>
          <div className="months">
            {months.map((m) => (
              <button key={m} disabled={m > thisMonth} aria-current={m === selected || undefined} onClick={() => onPick(m)}>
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
