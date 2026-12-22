// Dates are stored as "YYYY-MM-DD" text in the phone's own time zone, and months as "YYYY-MM".

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** Used in place of a month to mean everything together. */
export const ALL = 'all';

const pad = (n: number) => String(n).padStart(2, '0');

export function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function today(): string {
  return toIsoDate(new Date());
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return toIsoDate(new Date(y, m - 1, d + days));
}

export function isRealDate(date: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && addDays(date, 0) === date;
}

export function isRealMonth(month: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(month);
}

export function monthOf(date: string): string {
  return date.slice(0, 7);
}

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number);
  return monthOf(toIsoDate(new Date(y, m - 1 + by, 1)));
}

/** "2026-12" -> "December 2026" */
export function monthLabel(month: string): string {
  if (month === ALL) return 'All months';
  const [y, m] = month.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

/** "2026-12-22" -> "22 Dec 2026" */
export function dateLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`;
}

/** Every month from `first` to `last`, both included. */
export function monthsBetween(first: string, last: string): string[] {
  const months: string[] = [];
  for (let m = first; m <= last; m = shiftMonth(m, 1)) months.push(m);
  return months;
}

/** The days of a month, and how many empty boxes come before the 1st when weeks start on Sunday. */
export function monthGrid(month: string): { blanks: number; days: string[] } {
  const [y, m] = month.split('-').map(Number);
  const count = new Date(y, m, 0).getDate();
  return {
    blanks: new Date(y, m - 1, 1).getDay(),
    days: Array.from({ length: count }, (_, i) => `${month}-${pad(i + 1)}`),
  };
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** "2026-12-22" -> "Tuesday, 22 December 2026" */
export function longDateLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return `${WEEKDAYS[new Date(y, m - 1, d).getDay()]}, ${d} ${MONTHS[m - 1]} ${y}`;
}
