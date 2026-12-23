import { mdiChevronRight } from '@mdi/js';
import { useLayoutEffect, useRef } from 'react';
import { db } from './db';
import { Icon } from './Icon';
import { ALL, daysOf, monthLabel, monthOf, monthsBetween, shiftMonth, today, touches } from './lib/dates';
import { formatPaise, formatShort } from './lib/money';
import { summarise, type MonthSummary } from './lib/totals';
import { paths } from './router';

/** The three things she can follow, in the order they are shown. */
export const MEASURES = ['credited', 'saved', 'spent'] as const;
export type Measure = (typeof MEASURES)[number];

export const measureLabel = (what: Measure, amount: number) =>
  what === 'credited' ? 'Credited' : what === 'spent' ? 'Spent' : amount < 0 ? 'Overspent by' : 'Saved';
export const measureAmount = (what: Measure, amount: number) =>
  formatPaise(what === 'saved' ? Math.abs(amount) : amount);

export type MonthTotals = { month: string; summary: MonthSummary };

/** Six months ending now, or ending at the chosen dates when those are further back. For longer periods, up to a year. */
export async function loadMonths(month: string): Promise<MonthTotals[]> {
  const now = monthOf(today());
  const chosen = daysOf(month);
  const [start, end] = [monthOf(chosen.from), monthOf(chosen.to)];
  let last = end > shiftMonth(now, -6) ? now : end;
  let first = shiftMonth(last, -5);
  if (month !== ALL && start < first) first = start < shiftMonth(last, -11) ? shiftMonth(last, -11) : start;
  if (month === ALL) {
    const [oldest, newest] = await Promise.all([db.transactions.orderBy('date').first(), db.transactions.orderBy('date').last()]);
    if (newest && monthOf(newest.date) < shiftMonth(now, -5)) last = monthOf(newest.date);
    const [yearAgo, oldestMonth] = [shiftMonth(last, -11), oldest ? monthOf(oldest.date) : last];
    if (oldestMonth < first) first = oldestMonth < yearAgo ? yearAgo : oldestMonth;
  }
  const months = monthsBetween(first, last);
  const all = await db.transactions.where('date').between(months[0], `${last}-31`, true, true).toArray();
  return months.map((m) => ({ month: m, summary: summarise(all.filter((t) => monthOf(t.date) === m)) }));
}

/** Bars go up from the line, or down from it when the amount is below zero. */
function barHeights(amounts: number[], scale: number[], height: number) {
  const up = Math.max(0, ...scale);
  const down = Math.max(0, ...scale.map((n) => -n));
  const one = height / (up + down || 1);
  return { up: up * one, down: down * one, bars: amounts.map((n) => (n === 0 ? 0 : Math.max(3, Math.abs(n) * one))) };
}

/** One small graph per measure on Home. All three share a scale, so their bars can be compared. */
export function MoneyCards({ months, month, summary }: { months: MonthTotals[]; month: string; summary: MonthSummary }) {
  const biggest = Math.max(1, ...months.flatMap((m) => MEASURES.map((what) => Math.abs(m.summary[what]))));
  return (
    <div className="money-cards">
      {MEASURES.map((what) => {
        const amounts = months.map((m) => m.summary[what]);
        const lowest = Math.min(0, ...amounts);
        const { up, down, bars } = barHeights(amounts, [biggest, lowest], 46);
        return (
          <a key={what} className={`card money-card money-${what}`} href={paths.money(what, month)}>
            <span className="money-text">
              {measureLabel(what, summary[what])}
              <strong>{measureAmount(what, summary[what])}</strong>
            </span>
            <span className={`mini${months.length > 6 ? ' mini-many' : ''}${month === ALL ? ' mini-all' : ''}`} aria-hidden="true">
              {months.map((m, i) => (
                <span key={m.month} className={month !== ALL && touches(month, m.month) ? 'mini-now' : undefined}>
                  <span className="up" style={{ height: up }}>
                    {amounts[i] > 0 && <i style={{ height: bars[i] }} />}
                  </span>
                  {down > 0 && (
                    <span className="down" style={{ height: down }}>
                      {amounts[i] < 0 && <i style={{ height: bars[i] }} />}
                    </span>
                  )}
                  <small>{monthLabel(m.month)[0]}</small>
                </span>
              ))}
            </span>
            <Icon path={mdiChevronRight} />
          </a>
        );
      })}
    </div>
  );
}

/** The big version, with amounts. Tap a bar to see that month. */
export function MoneyGraph({ months, month, what, onPick }: { months: MonthTotals[]; month: string; what: Measure; onPick: (month: string) => void }) {
  const amounts = months.map((m) => m.summary[what]);
  const { up, down, bars } = barHeights(amounts, amounts, 120);
  const box = useRef<HTMLElement>(null);
  // Newest months first in view when they don't all fit.
  useLayoutEffect(() => {
    const graph = box.current!;
    const chosen = graph.querySelector<HTMLElement>('[aria-current]');
    graph.scrollLeft = chosen ? chosen.offsetLeft - graph.clientWidth / 2 : graph.scrollWidth;
  }, []);
  return (
    <section ref={box} className={`card graph money-${what}${month === ALL ? ' graph-all' : ''}`}>
      {months.map((m, i) => (
        <button
          key={m.month}
          aria-label={`${monthLabel(m.month)}, ${measureLabel(what, amounts[i])} ${measureAmount(what, amounts[i])}`}
          aria-current={(month !== ALL && touches(month, m.month)) || undefined}
          onClick={() => onPick(m.month)}
        >
          <span className="up" style={{ height: up + 20 }}>
            {amounts[i] > 0 && <>{formatShort(amounts[i])}<i style={{ height: bars[i] }} /></>}
          </span>
          {down > 0 && (
            <span className="down" style={{ height: down + 20 }}>
              {amounts[i] < 0 && <><i style={{ height: bars[i] }} />{formatShort(amounts[i])}</>}
            </span>
          )}
          <span className="graph-month">{monthLabel(m.month).slice(0, 3)}</span>
        </button>
      ))}
    </section>
  );
}
