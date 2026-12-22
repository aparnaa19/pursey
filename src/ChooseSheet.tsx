import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { CategoryTiles, ReceivedTiles } from './CategoryTiles';
import { chooseCategory } from './choices';
import { db, type Transaction } from './db';
import { choiceOf, isMoneyIn } from './lib/categorise';
import { dateLabel } from './lib/dates';
import { formatPaise } from './lib/money';
import { Sheet } from './Sheet';

/** Pick a category for a payee, or for just this payment when `allowOne` is set. */
export function ChooseSheet({
  payment,
  group = [payment],
  allowOne,
  onClose,
}: {
  payment: Transaction;
  /** All the payments being decided together. */
  group?: Transaction[];
  allowOne: boolean;
  onClose: () => void;
}) {
  const categories = useLiveQuery(() => db.categories.orderBy('order').toArray());
  const [scope, setScope] = useState<'all' | 'one'>(payment.single ? 'one' : 'all');
  const [picked, setPicked] = useState(choiceOf(payment));
  const received = isMoneyIn(payment);
  const [failed, setFailed] = useState(false);

  async function save() {
    if (!picked) return;
    try {
      await chooseCategory(payment, picked, scope);
      onClose();
    } catch {
      setFailed(true);
    }
  }

  return (
    <Sheet label={`Choose a category for ${payment.payee}`} onClose={onClose}>
      <h2 className="choose-name">{payment.payee}</h2>
      <p className={received ? 'choose-way way-in' : 'choose-way'}>
        <strong>
          {received ? 'You received' : 'You paid'} {formatPaise(group.reduce((sum, t) => sum + t.amountPaise, 0))}
        </strong>
        {group.length === 1 ? ` on ${dateLabel(payment.date)}` : ` in ${group.length} payments`}
      </p>
      {group.length > 1 && (
        <ul className="choose-dates">
          {[...group].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4).map((t) => (
            <li key={t.id}>{dateLabel(t.date)}<span>{formatPaise(t.amountPaise)}</span></li>
          ))}
          {group.length > 4 && <li>and {group.length - 4} more</li>}
        </ul>
      )}
      {received && <ReceivedTiles selected={picked} onPick={setPicked} />}
      {categories && (
        <CategoryTiles
          categories={categories}
          selected={picked}
          onPick={setPicked}
          selfTransfer={!received}
          legend={received ? 'Or count it as spending' : undefined}
        />
      )}
      {allowOne && (
        <div className="segments choose-scope">
          {(['all', 'one'] as const).map((s) => (
            <label key={s}>
              <input type="radio" name="scope" checked={scope === s} onChange={() => setScope(s)} />
              <span>{s === 'all' ? 'Every time' : 'Only this time'}</span>
            </label>
          ))}
        </div>
      )}
      {failed && <p className="problem">That did not save. Please try again.</p>}
      <button type="button" className="button" disabled={!picked} onClick={() => void save()}>
        Save
      </button>
    </Sheet>
  );
}
