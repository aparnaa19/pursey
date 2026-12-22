import { mdiArrowLeft, mdiChevronRight } from '@mdi/js';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { undecided } from '../choices';
import { ChooseSheet } from '../ChooseSheet';
import type { Transaction } from '../db';
import { CategoryIcon, Icon } from '../Icon';
import { formatPaise } from '../lib/money';
import { Purse } from '../Purse';
import { goBack } from '../router';

export function ChooseScreen() {
  const groups = useLiveQuery(undecided);
  const [open, setOpen] = useState<Transaction | null>(null);
  if (!groups) return null;

  return (
    <main className="screen slide-in">
      <header className="title-bar">
        <button className="icon-button" aria-label="Back" onClick={goBack}>
          <Icon path={mdiArrowLeft} />
        </button>
        <h1>Needs your choice</h1>
      </header>
      {groups.length === 0 ? (
        <div className="blank">
          <Purse mood="happy" />
          <h2>All sorted!</h2>
          <p>Every payment has a category.</p>
        </div>
      ) : (
        <>
          <p className="choose-hint">Tap a name and pick a category. I’ll remember it for next time.</p>
          <ul className="card">
            {groups.map(({ key, payments, totalPaise }) => (
              <li key={key}>
                <button className="row" onClick={() => setOpen(payments[0])}>
                  <CategoryIcon id={null} />
                  <span className="row-main row-line">
                    <span>
                      {payments[0].payee}
                      <small>
                        {payments.length} payment{payments.length === 1 ? '' : 's'}
                      </small>
                    </span>
                    <strong>{formatPaise(totalPaise)}</strong>
                  </span>
                  <Icon path={mdiChevronRight} />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {open && <ChooseSheet payment={open} allowOne={false} onClose={() => setOpen(null)} />}
    </main>
  );
}
