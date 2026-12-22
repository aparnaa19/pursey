// Reads a Google Pay statement. Each payment is a small block:
//   02 Nov, 2026   Paid to Some Shop               ₹559.57
//   10:15 AM       UPI Transaction ID: 6306…
//                  Paid by Some Bank 1234
import { readDate, resolve, textOf, type Line } from './lines';
import type { StatementRow } from './statement';

export interface GpayDetails {
  type: 'paid' | 'received' | 'self';
  payee: string;
  /** The 12-digit UPI transaction ID, which the bank's statement shows too. */
  ref: string | null;
  time: string;
  /** "Paid by Some Bank 1234" */
  account: string;
}

const TYPES: [GpayDetails['type'], RegExp][] = [
  ['self', /^self[ -]transfer (?:to|from)\s+/i],
  ['paid', /^(?:paid|sent) to\s+/i],
  ['received', /^received from\s+/i],
];
const AMOUNT = /(?:₹|\brs\.?|\binr)\s*(\d[\d,]*)(?:\.(\d{1,2}))?(?!\S)/i;
const TIME = /\b\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm)?(?!\S)/i;
const REF = /(?<!\d)\d{12}(?!\d)/;
const FAILED = /^(?:payment |transaction )?(?:failed|declined|cancelled|unsuccessful)\b/i;
/** Printed on every page, and not part of any payment. */
const PAGE_TEXT = /^(?:page \d|note\b|date (?:&|and) time|transaction (?:statement|details)|google pay\b)/i;

const typeOf = (text: string) => TYPES.find(([, pattern]) => pattern.test(text));

const paiseFrom = (text: string): number | null => {
  const m = AMOUNT.exec(text);
  return m ? Number(m[1].replace(/,/g, '')) * 100 + Number((m[2] ?? '').padEnd(2, '0')) : null;
};

interface Block { date: string; first: string; more: string[]; raw: string }

/** Returns null when this isn't a Google Pay statement. */
export function readGpay(lines: Line[]) {
  const blocks: Block[] = [];
  const top: string[] = [];
  let otherDates = 0;
  for (const line of lines) {
    const text = textOf(line.words);
    const found = readDate(line.words, 0);
    if (found?.date.year) {
      const first = textOf(line.words.slice(found.used));
      const date = resolve(found.date, true, null);
      if (date && !/^(?:-|–|to\b)/i.test(first)) {
        blocks.push({ date, first, more: [], raw: text });
        if (!typeOf(first)) otherDates++;
        continue;
      }
    }
    if (blocks.length === 0) top.push(text);
    else if (!PAGE_TEXT.test(text)) blocks.at(-1)!.more.push(text);
  }
  // Bank statements start their rows in many ways, but hardly ever like this.
  if (blocks.length === 0 || otherDates * 2 >= blocks.length) return null;

  const rows: StatementRow[] = [];
  const unreadable: string[] = [];
  let failed = 0;
  for (const { date, first, more, raw } of blocks) {
    const row = readBlock(first, more);
    if (row === 'failed') failed++;
    else if (row) rows.push({ date, balancePaise: null, ...row });
    else unreadable.push(raw);
  }
  return { rows, unreadable, failed, balance: checkTotals(top, rows, unreadable.length) };
}

function readBlock(first: string, more: string[]): Omit<StatementRow, 'date' | 'balancePaise'> | 'failed' | null {
  const type = typeOf(first);
  const amountPaise = paiseFrom(first) ?? more.map(paiseFrom).find((p) => p !== null);
  if (!type || !amountPaise) return null;

  let payee = first.replace(type[1], '').replace(AMOUNT, '').trim();
  let ref: string | null = null;
  let time = '';
  let account = '';
  let nameEnded = false;
  for (const line of more) {
    time ||= TIME.exec(line)?.[0] ?? '';
    const text = line.replace(TIME, '').replace(AMOUNT, '').trim();
    if (!text) continue;
    if (FAILED.test(text)) return 'failed';
    const isId = /transaction id/i.test(text) || REF.test(text);
    ref ??= REF.exec(text)?.[0] ?? null;
    if (isId) nameEnded = true;
    else if (/^(?:paid|received|debited|credited|deposited) (?:by|to|from|in|into)\b/i.test(text)) {
      account ||= text;
      nameEnded = true;
    } else if (!nameEnded) payee += ` ${text}`; // A long name that ran on to the next line.
  }
  if (!payee) return null;
  return {
    direction: type[0] === 'received' ? 'in' : 'out',
    amountPaise,
    description: payee,
    gpay: { type: type[0], payee, ref, time, account },
  };
}

/** The top of the statement prints how much was sent and received. */
function checkTotals(top: string[], rows: StatementRow[], unread: number): 'matches' | 'differs' | 'unknown' {
  const at = top.findIndex((l) => /\bsent\b/i.test(l) && /\breceived\b/i.test(l));
  if (at < 0) return 'unknown';
  const amounts = top.slice(at, at + 3).flatMap((l) => [...l.matchAll(new RegExp(AMOUNT, 'gi'))].map((m) => paiseFrom(m[0])!));
  if (amounts.length !== 2) return 'unknown';
  const sum = (types: string[]) => rows.filter((r) => types.includes(r.gpay!.type)).reduce((t, r) => t + r.amountPaise, 0);
  const received = sum(['received']) === amounts[1];
  // Some versions may count transfers to her own accounts as sent.
  const sent = sum(['paid']) === amounts[0] || sum(['paid', 'self']) === amounts[0];
  return sent && received ? 'matches' : unread > 0 ? 'unknown' : 'differs';
}
