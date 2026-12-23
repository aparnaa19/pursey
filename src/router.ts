// Screens live in the address (#/...), so the phone's own Back button works.
import { useSyncExternalStore } from 'react';
import { ALL, isRealDate, isRealMonth, monthOf, today } from './lib/dates';
import type { TransactionKind } from './db';
import type { Measure } from './MoneyGraphs';

export type OtherKind = Exclude<TransactionKind, 'spend'>;

export type Route =
  | { screen: 'home'; month: string }
  | { screen: 'upload' }
  | { screen: 'settings' }
  | { screen: 'ask' }
  | { screen: 'choose' }
  | { screen: 'categories' }
  | { screen: 'backup' }
  | { screen: 'appearance' }
  | { screen: 'currency' }
  | { screen: 'files' }
  | { screen: 'file'; id: string }
  | { screen: 'kind'; month: string; kind: OtherKind }
  | { screen: 'category'; month: string; categoryId: string | null }
  | { screen: 'money'; what: Measure; month: string }
  | { screen: 'calendar'; month: string; day: string | null }
  /** id: the entry to change. date: the day to start a new entry on. credit: money received, not spent. */
  | { screen: 'cash'; id: string | null; date: string | null; credit?: true };

/** Stands in for "no category chosen" in the address. */
const NONE = '-';

export const paths = {
  upload: '#/upload',
  settings: '#/settings',
  ask: '#/ask',
  choose: '#/choose',
  categories: '#/categories',
  backup: '#/backup',
  appearance: '#/appearance',
  currency: '#/currency',
  files: '#/files',
  file: (id: string) => `#/file/${id}`,
  kind: (month: string, kind: OtherKind) => `#/kind/${month}/${kind}`,
  addCredit: '#/cash/credit',
  money: (what: Measure, month: string) => `#/money/${month}/${what}`,
  home: (month: string = ALL) => `#/home/${month}`,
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
    if (a === 'credit') return { screen: 'cash', id: null, date: null, credit: true };
    if (a === 'on') return { screen: 'cash', id: null, date: b && isPastDay(b) ? b : null };
    return { screen: 'cash', id: a ? decodeURIComponent(a) : null, date: null };
  }
  if (screen === 'upload' || screen === 'settings' || screen === 'ask' || screen === 'choose' || screen === 'categories' || screen === 'backup' || screen === 'appearance' || screen === 'currency' || screen === 'files') {
    return { screen };
  }
  if (screen === 'file' && a) return { screen, id: a };
  if (screen === 'calendar') {
    return { screen, month: a && isRealMonth(a) ? a : monthOf(today()), day: b && isPastDay(b) ? b : null };
  }
  // Without a month, show everything together.
  const month = a && isRealMonth(a) ? a : ALL;
  if (screen === 'money' && (b === 'credited' || b === 'saved' || b === 'spent')) return { screen, what: b, month };
  if (screen === 'kind' && (b === 'credit' || b === 'refund' || b === 'cashback' || b === 'atm' || b === 'not_spending')) {
    return { screen, month, kind: b };
  }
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
  else replaceWith(paths.home());
}
