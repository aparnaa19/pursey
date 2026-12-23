import type { Transaction } from './db';
import { dateLabel, toIsoDate } from './lib/dates';

export const countOf = (n: number) => `${n} payment${n === 1 ? '' : 's'}`;

/** "3 to 28 Nov 2026", or "28 Oct to 3 Nov 2026" */
export function datesOf(payments: Transaction[]): string {
  const dates = payments.map((t) => t.date).sort();
  if (dates.length === 0) return '';
  const [first, last] = [dates[0], dates[dates.length - 1]];
  if (first === last) return dateLabel(first);
  const [day, month, year] = dateLabel(first).split(' ');
  const start = first.slice(0, 7) === last.slice(0, 7) ? day : first.slice(0, 4) === last.slice(0, 4) ? `${day} ${month}` : `${day} ${month} ${year}`;
  return `${start} to ${dateLabel(last)}`;
}

export const uploadedOn = (at: number) => `Uploaded ${dateLabel(toIsoDate(new Date(at)))}`;
