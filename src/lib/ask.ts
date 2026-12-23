// Answers typed questions about money, entirely on the phone. It looks for a time, a shop or
// category, and what is being asked, so every number comes from the saved entries.
import type { Category, Transaction, TransactionKind } from '../db';
import { longDateLabel, monthOf } from './dates';
import { formatPaise, worth } from './money';
import { parsePeriod, type Period } from './period';
import { summarise } from './totals';
import { CATEGORY_WORDS } from './words';

type Intent = 'spend' | 'refund' | 'cashback' | 'credit' | 'saved' | 'atm' | 'biggest' | 'topCategory';

type Subject =
  | { kind: 'category'; id: string; name: string }
  | { kind: 'payee'; words: string[]; found: boolean };

export interface Query {
  intent: Intent;
  period: Period | null;
  subject: Subject | null;
  cashOnly: boolean;
  /** "refund for the 25 November purchase": the date is when she bought it. */
  aboutPurchase: boolean;
  /** "Did I…", "Is there any…": start the answer with yes or no. */
  yesNo: boolean;
}

export interface Answer {
  text: string;
  payments: Transaction[];
  /** Remembered so "and last month?" works. */
  query: Query | null;
}

export interface AskData {
  transactions: Transaction[];
  categories: Category[];
  now: string;
}

const HELP =
  'I didn’t get that. Try asking how much you spent on a day or month, whether you bought something from a shop, or if a refund came.';

const INTENTS: [Intent, RegExp][] = [
  ['refund', /\b(refund\w*|money back|came back|returned)\b/],
  ['cashback', /\bcash ?backs?\b/],
  ['atm', /\b(atm|withdr[ae]w\w*|moved to cash)\b/],
  ['topCategory', /\b(which category|top category|spen[dt] (the )?most|most on|where did .*\bgo)\b/],
  ['biggest', /\b(biggest|largest|highest|most expensive|costliest)\b/],
  ['saved', /\b(save|saved|saving|savings|overspen[dt])\b/],
  ['credit', /\b(credit|credited|received?|income|earn(ed)?|got paid|come in|came in)\b/],
  ['spend', /\b(spen[dt]|spending|spends|paid|pay|payments?|cost|buy|bought|purchases?|orders?|ordered|expenses?|shopping)\b/],
];

const STOP = new Set(
  `a about add after all also am amount an and any anything anyone are as at be been before big biggest bought but buy by can cash
  cashback category check come came cost costliest could credit credited day days did do does done each earn earned else ever
  every expense expenses expensive find for from get give go got had happen happened has have hey hi highest how i if in into is it its just
  largest last let list many me money month months more most much my need no not now of off ok okay on one or order ordered
  orders our out over overspend overspent paid pay payment payments please purchase purchases rupees rs dollars usd received receive refund refunded
  refunds returned back save saved saving savings see shop shopping show so some something spend spending spends spent tell
  than that the their them there these they thing things this time to today told top total transaction transactions up
  us via want was we week were what whats when where whether which who why will with withdraw withdrawn withdrew withdrawal withdrawals would
  year years yet you your atm income moved till until total altogether items item stuff made make`.split(/\s+/),
);

const nameOf = (t: Transaction) => `${t.payee} ${t.note}`.toLowerCase();
const isIn = (p: Period | null, t: Transaction) => !p || (t.date >= p.from && t.date <= p.to);
const add = (list: Transaction[]) => list.reduce((sum, t) => sum + worth(t), 0);
const newestFirst = (list: Transaction[]) => [...list].sort((a, b) => b.date.localeCompare(a.date));
const count = (n: number) => `${n} payment${n === 1 ? '' : 's'}`;

export function parseQuestion(question: string, data: AskData): (Query & { problem: string | null }) | null {
  const text = question
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9/.\-&\s]/g, ' ')
    .replace(/[.](?!\d)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const { period, problem, rest } = parsePeriod(text, data.now);
  const asked = INTENTS.find(([, pattern]) => pattern.test(rest))?.[0];
  const words = rest.split(/[^a-z0-9]+/).filter((w) => w.length > 1 && (!STOP.has(w) || (w === 'shopping' && data.categories.some((c) => /\bshopping\b/i.test(c.name)))) && !/^\d+$/.test(w));

  const { subject, understood } = findSubject(words, data);
  if (!asked && !understood && (words.length > 0 || (!period && !problem))) return null;

  return {
    intent: asked ?? 'spend',
    period,
    problem,
    subject,
    cashOnly: /\b(in|by|with|using|much) cash\b/.test(rest),
    aboutPurchase: /\b(purchases?|orders?|ordered|bought|buy|for)\b/.test(rest),
    yesNo: /^(is|are|was|were|did|do|have|has|any)\b/.test(text),
  };
}

function findSubject(words: string[], data: AskData): { subject: Subject | null; understood: boolean } {
  let category: Category | undefined;
  const others: string[] = [];
  for (const word of words) {
    const match = data.categories.find(
      (c) =>
        CATEGORY_WORDS[c.id]?.includes(word) ||
        (word.length > 3 && c.name.toLowerCase().split(/[^a-z0-9]+/).includes(word)),
    );
    if (match) category ??= match;
    else others.push(word);
  }

  const known = others.filter((w) => w.length > 2 && data.transactions.some((t) => nameOf(t).includes(w)));
  if (known.length > 0) return { subject: { kind: 'payee', words: known, found: true }, understood: true };
  if (category) {
    return { subject: { kind: 'category', id: category.id, name: category.name }, understood: true };
  }
  if (others.length > 0) return { subject: { kind: 'payee', words: others, found: false }, understood: false };
  return { subject: null, understood: false };
}

export function ask(question: string, data: AskData, previous: Query | null = null): Answer {
  const parsed = parseQuestion(question, data);
  const isFollowUp = previous !== null && /^\s*(and|what about|how about)\b/i.test(question);
  if (!parsed) return { text: HELP, payments: [], query: previous };
  if (parsed.problem) return { text: parsed.problem, payments: [], query: previous };

  const query: Query = isFollowUp
    ? { ...previous, period: parsed.period ?? previous.period, subject: parsed.subject ?? previous.subject }
    : parsed;
  const { subject } = query;
  if (subject?.kind === 'payee' && !subject.found) {
    return {
      text: `I can’t find “${subject.words.join(' ')}” in anything you’ve added so far.`,
      payments: [],
      query,
    };
  }
  return { ...reply(query, data), query };
}

function reply(q: Query, data: AskData): { text: string; payments: Transaction[] } {
  const about = (t: Transaction) => {
    if (q.cashOnly && t.source !== 'cash') return false;
    if (!q.subject) return true;
    if (q.subject.kind === 'category') return t.categoryId === q.subject.id;
    const name = nameOf(t);
    return q.subject.words.every((w) => name.includes(w));
  };
  const pick = (kind: TransactionKind, period: Period | null) =>
    newestFirst(data.transactions.filter((t) => t.kind === kind && isIn(period, t) && about(t)));

  // Money questions without a time mean this month. Shop and refund questions look at everything.
  const thisMonth: Period = { from: `${monthOf(data.now)}-01`, to: data.now, label: 'this month' };
  const period = q.period ?? (q.subject?.kind === 'payee' ? null : thisMonth);
  const when = period?.label ?? 'so far';
  const at =
    q.subject === null ? '' : q.subject.kind === 'category' ? ` on ${q.subject.name}` : ` at ${title(q.subject.words)}`;

  switch (q.intent) {
    case 'refund':
      return refunds(q, pick);

    case 'cashback':
    case 'atm':
    case 'credit': {
      const list = pick(q.intent, q.intent === 'cashback' ? q.period : period);
      const time = q.intent === 'cashback' ? (q.period?.label ?? 'so far') : when;
      const total = formatPaise(add(list));
      const from = q.subject?.kind === 'payee' ? ` from ${title(q.subject.words)}` : '';
      const text = {
        cashback: list.length ? `You got ${total} cashback${from} ${time}.` : `No cashback${from} ${time}.`,
        atm: list.length ? `You took out ${total} from the ATM ${time}.` : `No ATM withdrawals ${time}.`,
        credit: list.length ? `${total} was credited${from} ${time}.` : `Nothing was credited${from} ${time}.`,
      }[q.intent];
      return { text, payments: list };
    }

    case 'saved': {
      const s = summarise(data.transactions.filter((t) => isIn(period, t)));
      const sums = `${formatPaise(s.credited)} came in and ${formatPaise(s.spent)} was spent`;
      return {
        text:
          s.saved < 0
            ? `You overspent by ${formatPaise(-s.saved)} ${when}. ${sums}.`
            : `You saved ${formatPaise(s.saved)} ${when}. ${sums}.`,
        payments: [],
      };
    }

    case 'biggest': {
      const list = pick('spend', period);
      if (list.length === 0) return { text: `You spent nothing${at} ${when}.`, payments: [] };
      const top = list.reduce((a, b) => (worth(b) > worth(a) ? b : a));
      return { text: `Your biggest payment${at} ${when} was ${formatPaise(worth(top))}.`, payments: [top] };
    }

    case 'topCategory': {
      const [top] = summarise(data.transactions.filter((t) => isIn(period, t))).categories;
      if (!top) return { text: `You spent nothing ${when}.`, payments: [] };
      const name = data.categories.find((c) => c.id === top.categoryId)?.name ?? 'payments with no category yet';
      return { text: `Most of it went on ${name}: ${formatPaise(top.totalPaise)} ${when}.`, payments: [] };
    }

    case 'spend': {
      const list = pick('spend', period);
      const lead = q.yesNo ? (list.length ? 'Yes. ' : 'No. ') : '';
      const how = q.cashOnly ? ' in cash' : '';
      const back = q.subject?.kind === 'category' || q.cashOnly ? 0 : add(pick('refund', period)) + add(pick('cashback', period));
      if (list.length === 0) {
        const extra = back ? ` ${formatPaise(back)} came back to you.` : '';
        return { text: `${lead}You spent nothing${how}${at} ${when}.${extra}`, payments: [] };
      }
      // Without a shop or category this must equal "Spent" on Home, which takes refunds off.
      if (!q.subject && back) {
        return {
          text: `You spent ${formatPaise(add(list) - back)} ${when}, after ${formatPaise(back)} in refunds and cashback.`,
          payments: list,
        };
      }
      const extra = back ? ` ${formatPaise(back)} came back to you.` : '';
      return { text: `${lead}You spent ${formatPaise(add(list))}${how}${at} ${when}, in ${count(list.length)}.${extra}`, payments: list };
    }
  }
}

function refunds(q: Query, pick: (kind: TransactionKind, period: Period | null) => Transaction[]) {
  // Matching refunds to purchases only makes sense for one day, or for one shop.
  const matching = q.aboutPurchase && (q.period?.from === q.period?.to || q.subject?.kind === 'payee');
  const purchases = q.period && matching ? pick('spend', q.period) : [];
  if (!q.period || !matching) {
    const list = pick('refund', q.period);
    const from = q.subject?.kind === 'payee' ? ` from ${title(q.subject.words)}` : '';
    const when = q.period?.label ?? 'so far';
    return {
      text: list.length
        ? `Yes, ${formatPaise(add(list))} was refunded${from} ${when}.`
        : `No refund${from} ${when}, going by what’s been added.`,
      payments: list,
    };
  }

  if (purchases.length === 0) {
    return { text: `I can’t see any purchase ${q.period.label}.`, payments: [] };
  }

  // A refund belongs to a purchase when it is from the same shop, on or after that day, and not bigger.
  const unused = pick('refund', null).filter((r) => r.date >= q.period!.from);
  const lines: string[] = [];
  const shown: Transaction[] = [];
  let missing = 0;
  for (const p of purchases) {
    const fits = unused.filter((r) => sameShop(p, r) && r.date >= p.date && worth(r) <= worth(p));
    const refund = fits.find((r) => worth(r) === worth(p)) ?? fits.at(-1);
    if (!refund) {
      missing++;
      continue;
    }
    unused.splice(unused.indexOf(refund), 1);
    shown.push(p, refund);
    lines.push(
      worth(refund) === worth(p)
        ? `Yes, the full ${formatPaise(worth(p))} from ${p.payee} came back on ${longDateLabel(refund.date)}.`
        : `Maybe. ${p.payee} sent back ${formatPaise(worth(refund))} on ${longDateLabel(refund.date)}, and you had paid ${formatPaise(worth(p))}.`,
    );
  }
  if (lines.length === 0) {
    return {
      text: `Not yet, going by what’s been added. You made ${count(purchases.length)} ${q.period.label} and I can’t see a refund for ${purchases.length === 1 ? 'it' : 'any of them'}.`,
      payments: purchases,
    };
  }
  if (missing > 0) lines.push(`No refund yet for the other ${count(missing)} that day.`);
  return { text: lines.join(' '), payments: shown };
}

const NOT_A_NAME = new Set(['refund', 'reversal', 'cashback', 'from', 'the', 'and', 'pvt', 'ltd', 'private', 'limited', 'india', 'store', 'shop', 'pay', 'payment', 'payments', 'upi', 'online', 'services']);

function sameShop(a: Transaction, b: Transaction): boolean {
  const words = (t: Transaction) =>
    t.payee.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !NOT_A_NAME.has(w));
  const first = words(a)[0];
  return first !== undefined && first === words(b)[0];
}

const title = (words: string[]) => words.map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
