import { useState, type ChangeEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AskForStar } from '../AskForStar';
import { db, type Transaction } from '../db';
import { addNew, toTransactions, undoAdd } from '../importer';
import { dateLabel, monthLabel, monthOf } from '../lib/dates';
import { readStatement, type StatementResult } from '../lib/statement';
import { KINDS, PaymentRow } from '../PaymentRow';
import { categoryName } from './Home';
import { PasswordCancelled, readPdf } from '../pdf';
import { Purse } from '../Purse';
import { paths } from '../router';
import { Sheet } from '../Sheet';

type Read = Extract<StatementResult, { ok: true }>;
type FileResult =
  | { name: string; problem: string }
  | { name: string; read: Read; added: Transaction[]; already: number };

const PROBLEMS = {
  'no-text': 'This looks like a photo or scan, so I can’t read it. Please use the PDF downloaded from the bank.',
  'no-table': 'I couldn’t find the list of payments in this file.',
};

export function UploadScreen() {
  const [reading, setReading] = useState('');
  const [results, setResults] = useState<FileResult[]>([]);
  const [locked, setLocked] = useState<{ name: string; wasWrong: boolean; answer: (p: string | null) => void } | null>(null);

  async function readOne(file: File): Promise<FileResult> {
    const { name } = file;
    try {
      const items = await readPdf(
        file,
        (wasWrong) =>
          new Promise((resolve) => {
            setLocked({
              name,
              wasWrong,
              answer: (password) => {
                setLocked(null);
                resolve(password);
              },
            });
          }),
      );
      const read = readStatement(items);
      if (!read.ok) return { name, problem: PROBLEMS[read.reason] };
      const transactions = toTransactions(read.rows, read.isCard);
      const added = await addNew(transactions);
      return { name, read, added, already: transactions.length - added.length };
    } catch (error) {
      return {
        name,
        problem:
          error instanceof PasswordCancelled
            ? 'Not added, because it needs its password.'
            : 'I couldn’t open this file. Is it a PDF from the bank?',
      };
    }
  }

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])];
    event.target.value = '';
    if (files.length === 0) return;
    setResults([]);
    const done: FileResult[] = [];
    for (const file of files) {
      setReading(file.name);
      done.push(await readOne(file));
    }
    setReading('');
    setResults(done);
  }

  async function undo() {
    await undoAdd(results.flatMap((r) => ('added' in r ? r.added.map((t) => t.id) : [])));
    setResults([]);
  }

  const added = results.flatMap((r) => ('added' in r ? r.added : []));
  const needsChoice =
    useLiveQuery(() => db.transactions.filter((t) => t.kind === 'spend' && t.categoryId === null).count()) ?? 0;
  const latest = added.map((t) => t.date).sort().at(-1);

  return (
    <main className="screen">
      <header className="title-bar">
        <h1>Upload</h1>
      </header>

      {results.length === 0 && (
        <div className="blank">
          <Purse mood={reading ? 'sleepy' : 'happy'} />
          <h2>{reading ? 'Reading…' : 'Add a statement'}</h2>
          <p>{reading || 'Choose the PDF from your bank or Google Pay.'}</p>
        </div>
      )}
      {results.map((result, i) => (
        <ResultCard key={i} result={result} />
      ))}

      {!reading && (
        <div className="upload-actions">
          {latest && (
            <a className="button" href={paths.home(monthOf(latest))}>
              See {monthLabel(monthOf(latest))}
            </a>
          )}
          {needsChoice > 0 && (
            <a className="button button-soft" href={paths.choose}>
              Needs your choice ({needsChoice})
            </a>
          )}
          <label className={latest ? 'button button-soft' : 'button'}>
            {results.length ? 'Choose another file' : 'Choose files'}
            <input type="file" accept="application/pdf,.pdf" multiple onChange={(e) => void choose(e)} />
          </label>
          {added.length > 0 && (
            <button className="button button-plain" onClick={() => void undo()}>
              Undo this upload
            </button>
          )}
          {results.length === 0 && <p className="soon">Files are read on this phone and never sent anywhere.</p>}
        </div>
      )}

      {locked && <PasswordSheet key={String(locked.wasWrong)} {...locked} />}
      {results.some((r) => 'added' in r && r.added.length > 0) && <AskForStar />}
    </main>
  );
}

function ResultCard({ result }: { result: FileResult }) {
  // Read them back, so a category chosen here shows straight away.
  const live = useLiveQuery(async () => {
    const shown = 'added' in result ? result.added.slice(0, 5) : [];
    const [saved, categories] = await Promise.all([
      db.transactions.bulkGet(shown.map((t) => t.id)),
      db.categories.toArray(),
    ]);
    return { payments: saved.filter((t) => t !== undefined), names: new Map(categories.map((c) => [c.id, c.name])) };
  }, [result]);
  if ('problem' in result) {
    return (
      <section className="card result">
        <h2>{result.name}</h2>
        <p>{result.problem}</p>
      </section>
    );
  }
  const { read, added, already } = result;
  const gpay = read.rows.some((r) => r.gpay);
  return (
    <section className="card result">
      <h2>{result.name}</h2>
      <dl className="counts">
        <div>
          <dd>{added.length}</dd>
          <dt>added</dt>
        </div>
        <div>
          <dd>{already}</dd>
          <dt>already there</dt>
        </div>
        <div>
          <dd>{read.unreadable.length}</dd>
          <dt>couldn’t read</dt>
        </div>
      </dl>
      {read.balance === 'matches' && <p className="good">✓ Adds up with the {gpay ? 'totals' : 'balance'} in the statement</p>}
      {read.balance === 'differs' && (
        <p>These don’t fully add up with the {gpay ? 'totals' : 'balance'} in the statement, so please check them.</p>
      )}
      {read.failed > 0 && <p>Left out {read.failed} failed {read.failed === 1 ? 'payment' : 'payments'}, because no money moved.</p>}
      {read.isDollars && <p>This statement is in US dollars. The amounts are shown with ₹ and not converted.</p>}
      {read.unreadable.length > 0 && (
        <details>
          <summary>Show what I couldn’t read</summary>
          {read.unreadable.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </details>
      )}
      {added.length > 0 && (
        <ul>
          {live?.payments.map((t) => (
            <PaymentRow
              key={t.id}
              t={t}
              detail={`${dateLabel(t.date)}, ${t.kind === 'spend' ? categoryName(live.names, t.categoryId) : KINDS[t.kind].label}`}
              icon
            />
          ))}
          {added.length > 5 && <li className="row">and {added.length - 5} more</li>}
        </ul>
      )}
    </section>
  );
}

function PasswordSheet({
  name,
  wasWrong,
  answer,
}: {
  name: string;
  wasWrong: boolean;
  answer: (password: string | null) => void;
}) {
  const [password, setPassword] = useState('');
  return (
    <Sheet label="This file is locked" onClose={() => answer(null)}>
      <h2>{wasWrong ? 'That password didn’t work' : 'This file is locked'}</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (password) answer(password);
        }}
      >
        <p className="hint">{name}</p>
        <input
          className="password"
          type="password"
          aria-label="Password for this file"
          placeholder="Password"
          autoComplete="off"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <p className="hint">Your bank’s email usually says what it is. It isn’t saved.</p>
        <button className="button">Open</button>
        <button type="button" className="button button-plain" onClick={() => answer(null)}>
          Skip this file
        </button>
      </form>
    </Sheet>
  );
}
