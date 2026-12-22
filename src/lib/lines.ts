// Turns the loose pieces of text in a PDF into lines, and reads dates in them.
import { isRealDate, today } from './dates';

/** A piece of text and where it sits. y grows downwards. */
export interface TextItem {
  page: number;
  x: number;
  y: number;
  width: number;
  text: string;
}

export interface Word { x: number; to: number; text: string }
export interface Line { page: number; y: number; words: Word[] }
export interface RawDate { a: number; b: number; year: number | null; monthKnown: boolean }

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export const MONTH = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*';

export function toLines(items: TextItem[]): Line[] {
  const words = items
    .filter((i) => i.text.trim() && !/^\*(start|end)\*/.test(i.text))
    .flatMap((i) => {
      const each = i.width / i.text.length;
      return [...i.text.matchAll(/\S+/g)].map((m) => ({
        page: i.page, y: i.y, x: i.x + m.index * each, to: i.x + (m.index + m[0].length) * each, text: m[0],
      }));
    })
    .sort((a, b) => a.page - b.page || a.y - b.y);

  const lines: Line[] = [];
  for (const { page, y, ...word } of words) {
    const line = lines.at(-1);
    if (line && line.page === page && y - line.y <= 2.5) line.words.push(word);
    else lines.push({ page, y, words: [word] });
  }
  for (const line of lines) line.words.sort((a, b) => a.x - b.x);
  return lines;
}

export const textOf = (words: Word[]) => words.map((w) => w.text).join(' ');

export function readDate(words: Word[], at: number): { date: RawDate; used: number } | null {
  for (let used = 3; used >= 1; used--) {
    const text = words.slice(at, at + used).map((w) => w.text).join(' ').toLowerCase();
    if (words.length < at + used) continue;
    const year = (y?: string) => (y ? Number(y.length === 2 ? `20${y}` : y) : null);
    let m = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}|\d{2}))?$/.exec(text);
    if (m) return { date: { a: +m[1], b: +m[2], year: year(m[3]), monthKnown: false }, used };
    m = new RegExp(`^(\\d{1,2})[ /-]?${MONTH}[ ,/-]*(\\d{4}|\\d{2})?$`).exec(text);
    if (m) return { date: { a: +m[1], b: MONTHS.indexOf(m[2]) + 1, year: year(m[3]), monthKnown: true }, used };
    m = new RegExp(`^${MONTH} (\\d{1,2})(?:, ?| )?(\\d{4})?$`).exec(text);
    if (m) return { date: { a: +m[2], b: MONTHS.indexOf(m[1]) + 1, year: year(m[3]), monthKnown: true }, used };
  }
  return null;
}

export function resolve(d: RawDate, dayFirst: boolean, period: { from: string; to: string } | null): string | null {
  const [day, month] = d.monthKnown || dayFirst ? [d.a, d.b] : [d.b, d.a];
  const make = (y: number) => {
    const date = `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return isRealDate(date) ? date : null;
  };
  if (d.year) return make(d.year);
  // No year printed: use the statement's period, or else the latest date that has already happened.
  const last = period?.to ?? today();
  const year = Number(last.slice(0, 4));
  return [make(year), make(year - 1)].find((date) => date !== null && date <= last) ?? null;
}
