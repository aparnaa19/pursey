// Reads the payments out of a bank statement's text. It finds the columns by their headings,
// so it is not tied to one bank, and uses the running balance to check what it read.
import { readGpay, type GpayDetails } from './gpay';
import { MONTH, readDate, resolve, textOf, toLines, type Line, type RawDate, type TextItem, type Word } from './lines';

export interface StatementRow {
  date: string;
  direction: 'in' | 'out';
  amountPaise: number;
  description: string;
  balancePaise: number | null;
  /** Only for rows from a Google Pay statement. */
  gpay?: GpayDetails;
}

export type StatementResult =
  | { ok: false; reason: 'no-text' | 'no-table' }
  | {
      ok: true;
      rows: StatementRow[];
      /** Lines that look like payments but could not be understood. Never dropped silently. */
      unreadable: string[];
      /** The file is in US dollars, not rupees. */
      isDollars: boolean;
      isCard: boolean;
      /** Payments that failed, so no money moved. Left out on purpose. */
      failed: number;
      /** Whether the amounts add up with the balances or totals printed in the file. */
      balance: 'matches' | 'differs' | 'unknown';
    };

type Role = 'date' | 'description' | 'ref' | 'out' | 'in' | 'amount' | 'balance';
interface Column { role: Role; from: number; to: number }
interface Draft {
  date: RawDate;
  amount: number | null;
  direction: 'in' | 'out' | null;
  balance: number | null;
  minus: boolean;
  before: string[];
  text: string[];
  raw: string;
}

const HEADINGS: [Role, RegExp][] = [
  ['date', /^date$/],
  ['description', /^(description|particulars?|narration|remarks|details)$/],
  ['ref', /^(ref|chq|cheque|reference|utr)$/],
  ['out', /^(withdrawals?|debits?|dr)$/],
  ['in', /^(deposits?|credits?|cr)$/],
  ['amount', /^(amount|amt)$/],
  ['balance', /^balance$/],
];
const MONEY: Role[] = ['out', 'in', 'amount', 'balance'];
const AMOUNT = /^([-+−(]?)(?:₹|rs\.?|inr|\$)?([-−]?)(\d[\d,]*\.\d{2})(\)?)([-−]?)\(?(cr|dr)?\)?\.?$/i;
const CR_DR = /^\(?(cr|dr)\)?\.?$/i;
const EDGE_OF_TABLE = /\b(beginning|opening|ending|closing) balance\b|\b(balance )?(brought|carried) forward\b|\bb\/f\b|\bc\/f\b|^(grand |sub)?total\b|^page \d|\bpage \d+ of \d+/i;

function findColumns(lines: Line[], at: number): Column[] | null {
  const main = lines[at];
  const near = lines.filter((l) => l.page === main.page && Math.abs(l.y - main.y) <= 14);
  const columns: Column[] = [];
  for (const line of near) {
    for (const word of line.words) {
      for (const part of word.text.toLowerCase().split(/[^a-z]+/)) {
        const role = HEADINGS.find(([, pattern]) => pattern.test(part))?.[0];
        if (!role) continue;
        const same = columns.find((c) => c.role === role);
        if (!same) columns.push({ role, from: word.x, to: word.to });
        // "Deposit" over "(Cr)" is one column. A second date column further right is not wanted.
        else if (role !== 'date' && word.x < same.to + 30 && word.to > same.from - 30) {
          same.from = Math.min(same.from, word.x);
          same.to = Math.max(same.to, word.to);
        } else if (role === 'date' && word.x < same.from) Object.assign(same, { from: word.x, to: word.to });
      }
    }
  }
  const has = (role: Role) => columns.some((c) => c.role === role);
  // "Withdrawal Amount" and "Deposit Amount" are the out and in columns, not a third one.
  const useful = has('out') && has('in') ? columns.filter((c) => c.role !== 'amount') : columns;
  const onMain = main.words.some((w) => /^date$/i.test(w.text.replace(/[^a-z]/gi, '')));
  const money = useful.filter((c) => MONEY.includes(c.role) && c.role !== 'balance');
  return onMain && has('date') && has('description') && money.length > 0 ? useful : null;
}

function readAmount(text: string): { paise: number; sign: 'minus' | 'cr' | 'dr' | null } | null {
  const m = AMOUNT.exec(text);
  if (!m) return null;
  const [rupees, paise] = m[3].replace(/,/g, '').split('.');
  const minus = /[-−(]/.test(m[1]) || m[2] || m[5];
  return {
    paise: Number(rupees) * 100 + Number(paise),
    sign: minus ? 'minus' : ((m[6]?.toLowerCase() as 'cr' | 'dr' | undefined) ?? null),
  };
}

function findPeriod(text: string): { from: string; to: string } | null {
  const day = `(?:\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{4}|\\d{1,2}[ -]${MONTH}[ ,-]+\\d{4}|${MONTH} \\d{1,2}, ?\\d{4})`;
  const m = new RegExp(`(${day})\\s*(?:through|to|-|–)\\s*(${day})`, 'i').exec(text);
  if (!m) return null;
  const read = (s: string, dayFirst: boolean) => {
    const words = s.trim().split(/\s+/).map((t) => ({ x: 0, to: 0, text: t }));
    const found = readDate(words, 0);
    return found && resolve(found.date, dayFirst, null);
  };
  // The second date sits after the day pattern's own month groups.
  const second = m.slice(2).filter((g) => g && /\d/.test(g)).at(-1)!;
  for (const dayFirst of [true, false]) {
    const [from, to] = [read(m[1], dayFirst), read(second, dayFirst)];
    if (from && to && from <= to) return { from, to };
  }
  return null;
}

export function readStatement(items: TextItem[]): StatementResult {
  const lines = toLines(items);
  const everything = lines.map((l) => textOf(l.words)).join('\n');
  if (everything.replace(/\s/g, '').length < 40) return { ok: false, reason: 'no-text' };

  const gpay = readGpay(lines);
  if (gpay) return { ok: true, isDollars: false, isCard: false, ...gpay };

  const { drafts, opening, found } = collectRows(lines);
  if (!found) return { ok: false, reason: 'no-table' };

  const isDollars = /\$\s?\d/.test(everything) && !/₹|\binr\b|\brs\b|\brs\.?\s?\d|\brupees?\b|\bifsc\b|\bupi\b|\bneft\b/i.test(everything);
  const isCard = /minimum (amount|payment) due|credit card statement|payment due date/i.test(everything);
  const period = findPeriod(everything);
  const dayFirst = isDayFirst(drafts, period, !isDollars);
  const { directions, balance } = findDirections(drafts, opening, isCard);

  const rows: StatementRow[] = [];
  const unreadable: string[] = [];
  drafts.forEach((d, i) => {
    const date = resolve(d.date, dayFirst, period);
    const direction = directions[i];
    const description = [...d.before, ...d.text].join(' ').replace(/\s+/g, ' ').trim();
    if (date && direction && d.amount) {
      rows.push({ date, direction, amountPaise: d.amount, description, balancePaise: d.balance });
    } else unreadable.push(d.raw);
  });
  return { ok: true, rows, unreadable, isDollars, isCard, failed: 0, balance };
}

function collectRows(lines: Line[]) {
  const drafts: Draft[] = [];
  let columns: Column[] | null = null;
  let headerEnd = 0;
  let opening: number | null = null;
  let inTable = false;
  /** The row being read, and the last line that belonged to it. */
  let current: Draft | null = null;
  let last: Line | null = null;
  /** Description lines printed above the row they belong to. */
  let waiting: string[] = [];

  lines.forEach((line, i) => {
    const header = findColumns(lines, i);
    if (header) {
      columns = header;
      headerEnd = line.y + 14;
      inTable = true;
      current = null;
      waiting = [];
      return;
    }
    if (!columns) return;
    const { date, amounts, rest } = readLine(line, columns);
    const text = textOf(line.words);
    const signedBalance = (a: Money) => (a.sign === 'minus' || a.sign === 'dr' ? -a.paise : a.paise);

    if (EDGE_OF_TABLE.test(text)) {
      const balance = amounts.find((a) => a.role === 'balance') ?? amounts.at(-1);
      if (balance && drafts.length === 0) opening = signedBalance(balance);
      if (!/opening|beginning|forward|b\/f/i.test(text)) inTable = false;
      current = null;
      waiting = [];
      return;
    }

    if (date) {
      const money = amounts.filter((a) => a.role !== 'balance' && a.paise > 0);
      if (money.length === 0 && !inTable) return;
      const only = money.length === 1 ? money[0] : null;
      const balance = amounts.find((a) => a.role === 'balance');
      current = {
        date,
        amount: only?.paise ?? null,
        direction:
          only?.role === 'in' || only?.role === 'out' ? only.role
          : only?.sign === 'cr' ? 'in'
          : only?.sign === 'dr' ? 'out'
          : null,
        balance: balance ? signedBalance(balance) : null,
        minus: only?.sign === 'minus',
        before: waiting,
        // A second date on the row is the "value date", not part of the description.
        text: rest.filter((t) => !readDate([{ x: 0, to: 0, text: t }], 0)),
        raw: text,
      };
      drafts.push(current);
      last = line;
      waiting = [];
      return;
    }

    if (!inTable || amounts.length > 0 || (!current && line.y <= headerEnd)) return;
    // No date and no money: more of the description, for whichever row is closer.
    const next = lines[i + 1];
    const above = current && last?.page === line.page ? line.y - last.y : Infinity;
    const below = next?.page === line.page ? next.y - line.y : Infinity;
    if (waiting.length === 0 && current && above <= below + 0.5 && above < 20) {
      current.text.push(...rest);
      last = line;
    } else if (below < 20) waiting.push(...rest);
  });
  return { drafts, opening, found: columns !== null };
}

interface Money { role: Role; paise: number; sign: 'minus' | 'cr' | 'dr' | null }

function readLine({ words }: Line, columns: Column[]) {
  const dateColumn = columns.find((c) => c.role === 'date')!;
  const at = words.findIndex((w) => w.x >= dateColumn.from - 25 && w.x <= dateColumn.to);
  const found = at >= 0 ? readDate(words, at) : null;
  const used = found?.used ?? 0;
  const amounts: Money[] = [];
  const rest: string[] = [];
  let afterAmount = false;
  words.forEach((w, n) => {
    // Skip the date itself and any serial number printed before it.
    if (found && n < at + used) return;
    const amount = w.to > dateColumn.to ? readAmount(w.text) : null;
    if (amount) {
      const next = words[n + 1];
      const suffix = next && next.x - w.to < 12 ? CR_DR.exec(next.text)?.[1].toLowerCase() : undefined;
      amounts.push({ role: nearestMoney(columns, w), paise: amount.paise, sign: (suffix as 'cr' | 'dr') ?? amount.sign });
    } else if (!(afterAmount && CR_DR.test(w.text))) rest.push(w.text);
    afterAmount = amount !== null;
  });
  return { date: found?.date ?? null, amounts, rest };
}

function nearestMoney(columns: Column[], w: Word): Role {
  const distance = (c: Column) => Math.max(0, c.from - w.to, w.x - c.to) + Math.abs(c.to - w.to) / 1000;
  return columns.filter((c) => MONEY.includes(c.role)).reduce((a, b) => (distance(b) < distance(a) ? b : a)).role;
}

function isDayFirst(drafts: Draft[], period: { from: string; to: string } | null, usual: boolean): boolean {
  const fits = (dayFirst: boolean) =>
    drafts.filter((d) => {
      const date = resolve(d.date, dayFirst, period);
      return date && (!period || (date >= period.from && date <= period.to));
    }).length;
  const [dayFirst, monthFirst] = [fits(true), fits(false)];
  return dayFirst === monthFirst ? usual : dayFirst > monthFirst;
}

/** Works out which way each payment went. A running balance settles it; otherwise the columns and signs do. */
function findDirections(drafts: Draft[], opening: number | null, isCard: boolean) {
  const signed = drafts.some((d) => d.minus);
  const printed = drafts.map((d) => {
    if (d.direction) return d.direction;
    if (isCard) return d.minus ? 'in' : 'out';
    if (d.minus) return 'out';
    return signed ? 'in' : null;
  });

  const walk = (order: number[], start: number | null) => {
    const found: ('in' | 'out' | null)[] = drafts.map(() => null);
    let previous = start;
    let right = 0;
    let wrong = 0;
    for (const i of order) {
      const { balance, amount } = drafts[i];
      if (balance !== null && previous !== null && amount) {
        if (balance - previous === amount) found[i] = 'in';
        else if (previous - balance === amount) found[i] = 'out';
        if (found[i]) right++;
        else wrong++;
      }
      previous = balance;
    }
    return { found, right, wrong };
  };
  const order = drafts.map((_, i) => i);
  const oldestFirst = walk(order, opening);
  const newestFirst = walk([...order].reverse(), null);
  const best = newestFirst.right > oldestFirst.right ? newestFirst : oldestFirst;

  return {
    directions: drafts.map((_, i) => best.found[i] ?? printed[i]),
    balance: best.right + best.wrong === 0 ? ('unknown' as const) : best.wrong === 0 ? ('matches' as const) : ('differs' as const),
  };
}
