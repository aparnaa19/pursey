import { mdiClose, mdiTrashCanOutline } from '@mdi/js';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState, type FormEvent } from 'react';
import { Calendar, calendarStart } from '../Calendar';
import { addCash, db, deleteTransaction, updateCash, type Category, type Transaction } from '../db';
import { CategoryTiles } from '../CategoryTiles';
import { Icon } from '../Icon';
import { addDays, dateLabel, monthOf, today } from '../lib/dates';
import { formatPaise, paiseToInput, parseAmount, SYMBOLS } from '../lib/money';
import { getLook } from '../look';
import { goBack } from '../router';
import { Sheet } from '../Sheet';

type OnDone = (message: string, date: string) => void;

/** Add a cash entry, or change an existing one when `id` is given. */
export function CashScreen({
  id,
  startDate,
  credit,
  onDone,
}: {
  id: string | null;
  startDate: string | null;
  /** Money received instead of spent. */
  credit: boolean;
  onDone: OnDone;
}) {
  const data = useLiveQuery(async () => ({
    categories: await db.categories.orderBy('order').toArray(),
    existing: id ? await db.transactions.get(id) : undefined,
  }), [id]);

  if (!data) return null;
  if (id !== null && data.existing?.source !== 'cash') {
    return (
      <main className="screen">
        <CashTitle text="Cash entry" />
        <p className="blank">This entry is no longer here.</p>
      </main>
    );
  }
  return (
    <CashForm
      categories={data.categories}
      existing={data.existing}
      startDate={startDate}
      credit={data.existing ? data.existing.kind === 'credit' : credit}
      onDone={onDone}
    />
  );
}

function CashTitle({ text, onDelete }: { text: string; onDelete?: () => void }) {
  return (
    <header className="title-bar">
      <button type="button" className="icon-button" aria-label="Close" onClick={goBack}>
        <Icon path={mdiClose} />
      </button>
      <h1>{text}</h1>
      {onDelete && (
        <button type="button" className="icon-button" aria-label="Delete" onClick={onDelete}>
          <Icon path={mdiTrashCanOutline} />
        </button>
      )}
    </header>
  );
}

function CashForm({
  categories,
  existing,
  startDate,
  credit,
  onDone,
}: {
  categories: Category[];
  existing: Transaction | undefined;
  startDate: string | null;
  credit: boolean;
  onDone: OnDone;
}) {
  const now = today();
  // An entry keeps the currency it was typed in.
  const currency = existing ? existing.currency : getLook().currency;
  const yesterday = addDays(now, -1);
  const [amount, setAmount] = useState(existing ? paiseToInput(existing.amountPaise) : '');
  const [categoryId, setCategoryId] = useState(existing?.categoryId ?? '');
  const [date, setDate] = useState(existing?.date ?? startDate ?? now);
  const [open, setOpen] = useState<'calendar' | 'delete' | null>(null);
  const otherDay = date !== now && date !== yesterday;
  const [note, setNote] = useState(existing?.note ?? '');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  async function run(work: () => Promise<unknown>, message: string) {
    setBusy(true);
    try {
      await work();
      onDone(message, date);
    } catch {
      setProblem('That did not save. Please try again.');
      setBusy(false);
    }
  }

  function save(event: FormEvent) {
    event.preventDefault();
    const amountPaise = parseAmount(amount);
    if (amountPaise === null) return setProblem('Type the amount, like 50 or 120.50');
    if (!credit && !categoryId) return setProblem('Tap a category');

    const entry = { amountPaise, currency, categoryId: credit ? null : categoryId, date, note };
    // Ask the browser not to clear our data when the phone runs low on space.
    void navigator.storage?.persist?.().catch(() => {});
    void run(
      () => (existing ? updateCash(existing.id, entry) : addCash(entry, credit ? 'credit' : 'spend')),
      `${formatPaise(amountPaise, currency ?? 'inr')} saved`,
    );
  }

  return (
    <form className="form slide-up" onSubmit={save} onChange={() => setProblem('')} noValidate>
      <div className="screen">
        <CashTitle
          text={existing ? 'Change entry' : credit ? 'Add money received' : 'Add cash'}
          onDelete={existing && (() => setOpen('delete'))}
        />

        <label className={amount ? 'amount' : 'amount amount-empty'}>
          <span aria-hidden="true">{SYMBOLS[currency ?? 'inr']}</span>
          <input
            aria-label={currency ? 'Amount in dollars' : 'Amount in rupees'}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            maxLength={14}
            autoFocus={!existing}
            style={{ width: `${Math.max(1, amount.length) + 0.3}ch` }}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>

        {!credit && <CategoryTiles categories={categories} selected={categoryId} onPick={setCategoryId} />}

        <fieldset className="when">
          <legend>When?</legend>
          <div className="segments">
            {[
              ['Today', now],
              ['Yesterday', yesterday],
            ].map(([label, value]) => (
              <label key={label}>
                <input
                  type="radio"
                  name="date"
                  checked={date === value}
                  onChange={() => setDate(value)}
                />
                <span>{label}</span>
              </label>
            ))}
            <button type="button" aria-pressed={otherDay} onClick={() => setOpen('calendar')}>
              {otherDay ? dateLabel(date) : 'Other day'}
            </button>
          </div>
        </fieldset>

        <label className="line-input">
          <span>{credit ? 'From' : 'Note'}</span>
          <input
            type="text"
            placeholder={credit ? 'Who or what, like Salary' : 'Optional'}
            maxLength={100}
            autoComplete="off"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
      </div>

      <div className="save-bar">
        <p className="problem" role="alert">
          {problem}
        </p>
        <button className="button" disabled={busy}>
          Save
        </button>
      </div>

      {open === 'calendar' && (
        <Sheet label="Choose the day" onClose={() => setOpen(null)}>
          <Calendar
            from={calendarStart(date)}
            showMonth={monthOf(date)}
            selected={date}
            onPick={(picked) => {
              setDate(picked);
              setOpen(null);
            }}
          />
        </Sheet>
      )}
      {open === 'delete' && existing && (
        <Sheet label="Delete this entry?" onClose={() => setOpen(null)}>
          <h2>Delete this {formatPaise(existing.amountPaise, currency ?? 'inr')} entry?</h2>
          <button
            type="button"
            className="button button-danger"
            onClick={() => void run(() => deleteTransaction(existing.id), 'Entry deleted')}
          >
            Delete
          </button>
          <button type="button" className="button button-plain" onClick={() => setOpen(null)}>
            Keep it
          </button>
        </Sheet>
      )}
    </form>
  );
}
