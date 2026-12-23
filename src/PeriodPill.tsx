import { mdiArrowLeft, mdiCalendarRange, mdiChevronDown, mdiChevronRight } from '@mdi/js';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Calendar, calendarStart } from './Calendar';
import { db } from './db';
import { Icon } from './Icon';
import { ALL, dateLabel, lastMonth, monthOf, periodFrom, periodLabel, shiftMonth, today } from './lib/dates';
import { Months } from './Months';
import { Sheet } from './Sheet';

/** Shows which dates are on screen. Tap it to choose others. */
export function PeriodPill({ period, onPick }: { period: string; onPick: (period: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="month-pill" aria-label={`${periodLabel(period)}. Choose dates`} onClick={() => setOpen(true)}>
        <Icon path={mdiCalendarRange} />
        {periodLabel(period)}
        <Icon path={mdiChevronDown} />
      </button>
      {open && (
        <PeriodSheet
          period={period}
          onClose={() => setOpen(false)}
          onPick={(picked) => {
            setOpen(false);
            onPick(picked);
          }}
        />
      )}
    </>
  );
}

function PeriodSheet({ period, onClose, onPick }: { period: string; onClose: () => void; onPick: (period: string) => void }) {
  const [view, setView] = useState<'list' | 'months' | 'dates'>('list');
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const dates = useLiveQuery(async () => (await db.transactions.orderBy('date').uniqueKeys()) as string[]);

  const now = monthOf(today());
  const year = now.slice(0, 4);
  const quick = [
    ['Last month', lastMonth()],
    ['This month', now],
    ['Last 3 months', periodFrom(`${shiftMonth(now, -2)}-01`, `${now}-31`)],
    ['This year', periodFrom(`${year}-01-01`, `${year}-12-31`)],
  ];

  /** The first tap is the first day, the second the last. A third starts again. */
  function tap(day: string) {
    if (!from || to) {
      setFrom(day);
      setTo(null);
    } else {
      setFrom(day < from ? day : from);
      setTo(day < from ? from : day);
    }
  }

  const title = view === 'list' ? 'Which dates?' : view === 'months' ? 'Choose a month' : !from ? 'Tap the first day' : !to ? 'Now tap the last day' : 'Your dates';
  return (
    <Sheet label="Which dates?" onClose={onClose}>
      <div className="sheet-title">
        {view !== 'list' && (
          <button className="icon-button" aria-label="Back to the list" onClick={() => setView('list')}><Icon path={mdiArrowLeft} /></button>
        )}
        <h2 aria-live="polite">{title}</h2>
      </div>
      {view === 'list' && (
        <>
          <div className="choices">
            {quick.map(([label, value]) => (
              <button key={label} aria-pressed={value === period} onClick={() => onPick(value)}>
                {label}
                <small>{periodLabel(value)}</small>
              </button>
            ))}
          </div>
          <button className="row choice-row" aria-pressed={period === ALL} onClick={() => onPick(ALL)}><span className="row-main">All months</span></button>
          <button className="row choice-row" onClick={() => setView('months')}><span className="row-main">Another month</span><Icon path={mdiChevronRight} /></button>
          <button className="row choice-row" onClick={() => setView('dates')}><span className="row-main">From one day to another</span><Icon path={mdiChevronRight} /></button>
        </>
      )}
      {view === 'months' && dates && <Months from={calendarStart(dates[0])} selected={period} onPick={onPick} />}
      {view === 'dates' && dates && (
        <>
          <Calendar from={calendarStart(dates[0])} showMonth={lastMonth()} selected={from} until={to} marked={new Set(dates)} onPick={tap} />
          <button className="button" disabled={!from} onClick={() => onPick(`${from}_${to ?? from}`)}>
            {!from ? 'Show' : to ? `Show ${periodLabel(`${from}_${to}`)}` : `Show only ${dateLabel(from)}`}
          </button>
        </>
      )}
    </Sheet>
  );
}
