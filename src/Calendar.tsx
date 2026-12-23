import { useEffect, useMemo, useRef } from 'react';
import { longDateLabel, monthGrid, monthLabel, monthOf, monthsBetween, shiftMonth, today } from './lib/dates';

/** January of last year, or of the year of the oldest entry if that is earlier. */
export function calendarStart(oldestDate?: string): string {
  const lastYear = shiftMonth(monthOf(today()), -12).slice(0, 4);
  const oldest = oldestDate?.slice(0, 4) ?? lastYear;
  return `${oldest < lastYear ? oldest : lastYear}-01`;
}

/** Months one below the other, ending with this month. Scroll to move, tap a day to choose it. */
export function Calendar({
  from,
  showMonth,
  selected,
  until,
  marked,
  onPick,
}: {
  from: string;
  showMonth: string;
  selected: string | null;
  /** The last day, when choosing several. */
  until?: string | null;
  /** Days that get a dot. */
  marked?: Set<string>;
  onPick: (date: string) => void;
}) {
  const now = today();
  const months = useMemo(() => monthsBetween(from, monthOf(now)), [from, now]);
  const scroller = useRef<HTMLDivElement>(null);

  // Open at the right month. Later taps must not move the calendar.
  useEffect(() => {
    const target = scroller.current?.querySelector<HTMLElement>(`[data-month="${showMonth}"]`);
    if (target && scroller.current) scroller.current.scrollTop = target.offsetTop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from]);

  return (
    <div className="calendar">
      <div className="weekdays" aria-hidden="true">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className="calendar-months" ref={scroller}>
        {months.map((month) => {
          const { blanks, days } = monthGrid(month);
          return (
            <section key={month} data-month={month}>
              <h2>{monthLabel(month)}</h2>
              <div className="days">
                {days.map((date, i) => (
                  <button
                    key={date}
                    type="button"
                    className={`day${date === now ? ' day-today' : ''}${selected && until && selected <= date && date <= until ? ' day-in' : ''}`}
                    style={i === 0 ? { gridColumnStart: blanks + 1 } : undefined}
                    disabled={date > now}
                    aria-label={longDateLabel(date) + (marked?.has(date) ? ', has entries' : '')}
                    aria-pressed={date === selected || date === until}
                    onClick={() => onPick(date)}
                  >
                    <span>{i + 1}</span>
                    {marked?.has(date) && <i />}
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
