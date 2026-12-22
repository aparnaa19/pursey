import { mdiArrowLeft, mdiSend } from '@mdi/js';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { db, type Transaction } from '../db';
import { Icon } from '../Icon';
import { ask, type Query } from '../lib/ask';
import { dateLabel, today } from '../lib/dates';
import { KINDS } from '../kinds';
import { PaymentRow } from '../PaymentRow';
import { Purse } from '../Purse';
import { goBack } from '../router';
import { categoryName } from './Home';

interface Message {
  mine: boolean;
  text: string;
  payments: Transaction[];
}

const EXAMPLES = [
  'How much did I spend this month?',
  'Any Amazon purchase this month?',
  'Did I get any refund last month?',
];
const MOST_ROWS = 6;

// Kept while the app is open, so opening an entry and coming back does not lose the chat. Never saved.
let chat: { messages: Message[]; query: Query | null } = { messages: [], query: null };

export function AskScreen() {
  const [messages, setMessages] = useState(chat.messages);
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);

  // Read the payments back, so a category chosen from the chat shows straight away.
  const live = useLiveQuery(async () => {
    const ids = messages.flatMap((m) => m.payments.slice(0, MOST_ROWS).map((t) => t.id));
    const [saved, categories] = await Promise.all([db.transactions.bulkGet(ids), db.categories.toArray()]);
    return {
      payments: new Map(saved.filter((t) => t !== undefined).map((t) => [t.id, t])),
      names: new Map(categories.map((c) => [c.id, c.name])),
    };
  }, [messages]);
  const names = live?.names ?? new Map<string, string>();

  useEffect(() => {
    if (messages.length > 0) end.current?.scrollIntoView({ block: 'end' });
  }, [messages]);

  async function send(question: string) {
    if (!question.trim()) return;
    setText('');
    const [transactions, categories] = await Promise.all([db.transactions.toArray(), db.categories.toArray()]);
    const answer = ask(question, { transactions, categories, now: today() }, chat.query);
    chat = {
      query: answer.query,
      messages: [
        ...chat.messages,
        { mine: true, text: question.trim(), payments: [] },
        { mine: false, text: answer.text, payments: answer.payments },
      ],
    };
    setMessages(chat.messages);
  }

  const detail = (t: Transaction) =>
    `${dateLabel(t.date)}, ${t.kind === 'spend' ? categoryName(names, t.categoryId) : KINDS[t.kind].label}`;

  return (
    <main className="chat slide-up">
      <header className="title-bar">
        <button className="icon-button" aria-label="Back" onClick={goBack}>
          <Icon path={mdiArrowLeft} />
        </button>
        <h1>Ask me</h1>
      </header>

      <div className="chat-list" aria-live="polite">
        <div className="chat-hello">
          <Purse mood="happy" size={64} />
          <p className="said">Hi! Ask me about your spending, shops or refunds.</p>
        </div>
        {messages.length === 0 && (
          <div className="examples">
            {EXAMPLES.map((q) => (
              <button key={q} onClick={() => void send(q)}>
                {q}
              </button>
            ))}
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i}>
            <p className={m.mine ? 'said said-me' : 'said'}>{m.text}</p>
            {m.payments.length > 0 && (
              <ul className="card said-list">
                {m.payments.slice(0, MOST_ROWS).map((old) => live?.payments.get(old.id) ?? old).map((t) => (
                  <PaymentRow key={t.id} t={t} detail={detail(t)} icon />
                ))}
                {m.payments.length > MOST_ROWS && (
                  <li className="row">and {m.payments.length - MOST_ROWS} more</li>
                )}
              </ul>
            )}
          </div>
        ))}
        <div ref={end} />
      </div>

      <form
        className="chat-box"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void send(text);
        }}
      >
        <input
          aria-label="Your question"
          placeholder="Type your question"
          autoComplete="off"
          enterKeyHint="send"
          maxLength={200}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button aria-label="Send" disabled={!text.trim()}>
          <Icon path={mdiSend} size={20} />
        </button>
      </form>
    </main>
  );
}
