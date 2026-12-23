import { monthLabel, monthOf } from './dates';

/** Does a file match what she typed? Looks at its name and the months of its payments. Every word must be found. */
export function fileMatches(search: string, name: string, dates: string[]): boolean {
  const months = [...new Set(dates.map(monthOf))].map(monthLabel);
  const text = [name, ...months].join(' ').toLowerCase();
  return search.toLowerCase().split(/\s+/).every((word) => text.includes(word));
}
