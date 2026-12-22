// Screens live in the address (#/...), so the phone's own Back button works.
import { useSyncExternalStore } from 'react';
import { isRealDate, isRealMonth, monthOf, today } from './lib/dates';
import type { Measure } from './MoneyGraphs';

export type Route =
  | { screen: 'home'; month: string }
  | { screen: 'upload' }
  | { screen: 'settings' }
  | { screen: 'ask' }
  | { screen: 'choose' }
  | { screen: 'categories' }
  | { screen: 'backup' }
  | { screen: 'category'; month: string; categoryId: string | null }
  | { screen: 'money'; what: Measure; month: string }
  | { screen: 'calendar'; month: string; day: string | null }
  /** id: the entry to change. date: the day to start a new entry on. */
  | { screen: 'cash'; id: string | null; date: string | null };

/** Stands in for "no category chosen" in the address. */
const NONE = '-';

export const paths = {
  upload: '#/upload',
  settings: '#/settings',
  ask: '#/ask',
  choose: '#/choose',
  categories: '#/categories',
  backup: '#/backup',
  money: (what: Measure, month: string) => `#/money/${month}/${what}`,
  home: (month: string) => `#/home/${month}`,
  category: (month: string, categoryId: string | null) =>
    `#/category/${month}/${encodeURIComponent(categoryId ?? NONE)}`,
  calendar: (month: string, day?: string) => `#/calendar/${month}${day ? '/' + day : ''}`,
  cashOn: (date: string) => `#/cash/on/${date}`,
  cash: (id?: string) => (id ? `#/cash/${encodeURIComponent(id)}` : '#/cash'),
};

const isPastDay = (date: string) => isRealDate(date) && date <= today();

function parse(hash: string): Route {
  const [screen, a, b] = hash.replace(/^#\/?/, '').split('/');
  if (screen === 'cash') {
    if (a === 'on') return { screen: 'cash', id: null, date: b && isPastDay(b) ? b : null };
    return { screen: 'cash', id: a ? decodeURIComponent(a) : null, date: null };
  }
  if (screen === 'upload' || screen === 'settings' || screen === 'ask' || screen === 'choose' || screen === 'categories' || screen === 'backup') {
    return { screen };
  }
  const month = a && isRealMonth(a) ? a : monthOf(today());
  if (screen === 'money' && (b === 'credited' || b === 'saved' || b === 'spent')) return { screen, what: b, month };
  if (screen === 'calendar') return { screen, month, day: b && isPastDay(b) ? b : null };
  if (screen === 'category' && b) {
    return { screen: 'category', month, categoryId: b === NONE ? null : decodeURIComponent(b) };
  }
  return { screen: 'home', month };
}

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

export function useRoute(): Route {
  return parse(useSyncExternalStore(subscribe, () => location.hash));
}

/** Go somewhere without adding a step for the Back button. */
export function replaceWith(path: string) {
  location.replace(path);
}

export function goBack() {
  if (history.length > 1) history.back();
  else replaceWith(paths.home(monthOf(today())));
}
