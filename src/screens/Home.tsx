import { mdiCalendarMonth, mdiChevronRight } from '@mdi/js';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState, type CSSProperties } from 'react';
import { db, transactionsIn, usualPeriod } from '../db';
import { Badge, CategoryIcon, Icon, useCategoryLook } from '../Icon';
import { KINDS } from '../kinds';
import { ALL, isRealMonth, lastMonth, monthOf, periodLabel, today } from '../lib/dates';
import { hello } from '../lib/hello';
import { formatPaise } from '../lib/money';
import { summarise, type MonthSummary } from '../lib/totals';
import { useLook } from '../look';
import { loadMonths, MoneyCards } from '../MoneyGraphs';
import { NameSheet } from '../NameSheet';
import { PeriodPill } from '../PeriodPill';
import { Purse } from '../Purse';
import { paths, replaceWith } from '../router';
import { Slow } from '../Slow';
import { UploadedCard } from '../UploadedCard';

export function Home({ month: asked }: { month: string | null }) {
  const data = useLiveQuery(async () => {
    const month = asked ?? (await usualPeriod());
    const [transactions, categories, months, toChoose, total] = await Promise.all([
      transactionsIn(month),
      db.categories.toArray(),
      loadMonths(month),
      db.transactions.filter((t) => t.kind === 'spend' && t.categoryId === null).count(),
      db.transactions.count(),
    ]);
    return {
      asked,
      month,
      count: transactions.length,
      total,
      toChoose,
      months,
      summary: summarise(transactions),
      names: new Map(categories.map((c) => [c.id, c.name])),
    };
  }, [asked]);

  const month = data?.asked === asked ? data.month : asked ?? lastMonth();
  const summary = data?.asked === asked ? data.summary : null;

  return (
    <main className="screen">
      <header className="hero">
        <div className="hero-top">
          <Greeting />
          <a
            className="icon-button"
            href={isRealMonth(month) && month !== monthOf(today()) ? paths.calendar(month) : paths.calendar(monthOf(today()), today())}
            aria-label="Open calendar"
          >
            <Icon path={mdiCalendarMonth} />
          </a>
        </div>
        <h1><PeriodPill period={month} onPick={(m) => replaceWith(paths.home(m))} /></h1>
        {summary && (
          <div className="spent">
            <p>
              Spent
              <strong>{formatPaise(summary.spent)}</strong>
            </p>
            <a className="ask-purse" href={paths.ask} aria-label="Ask me about your money">
              <span className="bubble">Ask me!</span>
              <Purse mood={data?.count === 0 ? 'sleepy' : summary.saved < 0 ? 'worried' : 'happy'} />
            </a>
          </div>
        )}
      </header>
      {!data && <Slow />}
      {data && summary && <MoneyCards months={data.months} month={month} summary={summary} />}
      <UploadedCard />
      {data && data.toChoose > 0 && (
        <a className="card row choose-link" href={paths.choose}>
          <CategoryIcon id={null} />
          <strong className="row-main">Needs your choice ({data.toChoose})</strong>
          <Icon path={mdiChevronRight} />
        </a>
      )}

      {data && summary && data.count === 0 && (
        <div className="blank">
          <h2>{data.total > 0 ? `Nothing in ${periodLabel(month)}` : 'Nothing here yet'}</h2>
          {data.total > 0 && month !== ALL
            ? <button className="button button-soft see-all" onClick={() => replaceWith(paths.home(ALL))}>See all months</button>
            : <p>Tap Upload to add a statement, or Add cash for what you spent in cash.</p>}
        </div>
      )}
      {data && summary && data.count > 0 && (
        <>
          <Categories month={month} summary={summary} names={data.names} />
          <OtherMoney month={month} summary={summary} />
        </>
      )}
    </main>
  );
}

function Greeting() {
  const { name } = useLook();
  const [asking, setAsking] = useState(false);
  return (
    <>
      {name === undefined
        ? <button className="greeting" onClick={() => setAsking(true)}>{hello()}! <u>What’s your name?</u></button>
        : <p className="greeting">{hello(name)}</p>}
      {asking && <NameSheet onClose={() => setAsking(false)} />}
    </>
  );
}

function Categories({
  month,
  summary,
  names,
}: {
  month: string;
  summary: MonthSummary;
  names: Map<string, string>;
}) {
  const look = useCategoryLook();
  if (summary.categories.length === 0) return null;
  const biggest = summary.categories[0].totalPaise;

  return (
    <section className="card">
      <h2 className="section-title">Where it went</h2>
      <ul>
        {summary.categories.map(({ categoryId, totalPaise }) => (
          <li key={categoryId ?? ''}>
            <a className="row" href={categoryId === null ? paths.choose : paths.category(month, categoryId)}>
              <CategoryIcon id={categoryId} />
              <span className="row-main">
                <span className="row-line">
                  <span>{categoryName(names, categoryId)}</span>
                  <strong>{formatPaise(totalPaise)}</strong>
                </span>
                <span
                  className="bar"
                  style={{
                    width: `${(totalPaise / biggest) * 100}%`,
                    '--c': look(categoryId).colour,
                  } as CSSProperties}
                />
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function OtherMoney({ month, summary }: { month: string; summary: MonthSummary }) {
  const rows = [
    { kind: 'refund' as const, amount: summary.refunds },
    { kind: 'cashback' as const, amount: summary.cashback },
    { kind: 'atm' as const, amount: summary.movedToCash },
    { kind: 'not_spending' as const, amount: summary.selfTransfers },
  ].filter((row) => row.amount > 0);
  if (rows.length === 0) return null;

  return (
    <section className="card">
      <h2 className="section-title">Not counted as spent</h2>
      <ul>
        {rows.map(({ kind, amount }) => (
          <li key={kind}>
            <a className="row" href={paths.kind(month, kind)}>
              <Badge path={KINDS[kind].icon} colour={KINDS[kind].colour} />
              <span className="row-main row-line">
                <span>{KINDS[kind].list}</span>
                <strong>{formatPaise(amount)}</strong>
              </span>
              <Icon path={mdiChevronRight} />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function categoryName(names: Map<string, string>, id: string | null): string {
  return (id !== null && names.get(id)) || 'Not chosen yet';
}
