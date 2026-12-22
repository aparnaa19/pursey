import { mdiChevronRight } from '@mdi/js';
import { useState } from 'react';
import { ChooseSheet } from './ChooseSheet';
import type { Transaction } from './db';
import { Badge, CategoryIcon, Icon } from './Icon';
import { KINDS } from './kinds';
import { formatPaise } from './lib/money';
import { paths } from './router';

/** One payment in a list. Tap cash to change the entry, or anything else to say what it is. */
export function PaymentRow({ t, detail, icon }: { t: Transaction; detail: string; icon?: boolean }) {
  const [choosing, setChoosing] = useState(false);
  const title = t.payee || t.note || (t.kind === 'credit' ? 'Money received' : 'Cash');
  const moneyIn = t.kind === 'credit' || t.kind === 'refund' || t.kind === 'cashback';
  const content = (
    <>
      {icon &&
        (t.kind === 'spend' ? (
          <CategoryIcon id={t.categoryId} />
        ) : (
          <Badge path={KINDS[t.kind].icon} colour={KINDS[t.kind].colour} />
        ))}
      <span className="row-main row-line">
        <span>
          {title}
          <small>{detail}</small>
        </span>
        <strong>
          {moneyIn && '+'}
          {formatPaise(t.amountPaise)}
        </strong>
      </span>
    </>
  );

  if (t.source !== 'cash') {
    return (
      <li>
        <button className="row" aria-label={`Choose category for ${title}, ${formatPaise(t.amountPaise)}`} onClick={() => setChoosing(true)}>
          {content}
          <Icon path={mdiChevronRight} />
        </button>
        {choosing && <ChooseSheet payment={t} allowOne onClose={() => setChoosing(false)} />}
      </li>
    );
  }
  return (
    <li>
      <a
        className="row"
        href={paths.cash(t.id)}
        aria-label={`Change ${title}, ${formatPaise(t.amountPaise)}`}
      >
        {content}
        <Icon path={mdiChevronRight} />
      </a>
    </li>
  );
}

const PAGE = 100;

/** A long list is drawn a part at a time, so older phones don't stall on it. */
export function PaymentList({ payments, detail, icon }: { payments: Transaction[]; detail: (t: Transaction) => string; icon?: boolean }) {
  const [shown, setShown] = useState(PAGE);
  return (
    <>
      <ul className="card">
        {payments.slice(0, shown).map((t) => <PaymentRow key={t.id} t={t} detail={detail(t)} icon={icon} />)}
      </ul>
      {payments.length > shown && (
        <button className="button button-soft show-more" onClick={() => setShown(shown + PAGE)}>Show more</button>
      )}
    </>
  );
}
