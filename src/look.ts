// Her choices about the app: colour, light or dark, font, ₹ or $, and what to call her. Kept in localStorage, not the database,
// so it can be applied before the first screen is drawn.
import { useSyncExternalStore } from 'react';
import { cleanName } from './lib/hello';
import { isRate, showMoneyIn, USUAL_RATE } from './lib/money';

export const THEMES = [
  { id: 'pink', name: 'Pink', colour: '#eeb4c0', bar: '#f9e6ea' },
  { id: 'lavender', name: 'Lavender', colour: '#cbbce8', bar: '#ede8f7' },
  { id: 'peach', name: 'Peach', colour: '#f0c0a6', bar: '#faeae1' },
  { id: 'mint', name: 'Mint', colour: '#a9d6c1', bar: '#e2f1ea' },
  { id: 'sky', name: 'Sky', colour: '#abcdea', bar: '#e3eef7' },
] as const;

export const FONTS = [
  { id: 'nunito', name: 'Soft', family: "'Nunito Variable'" },
  { id: 'quicksand', name: 'Airy', family: "'Quicksand Variable'" },
  { id: 'baloo', name: 'Bubbly', family: "'Baloo 2 Variable'" },
  { id: 'phone', name: 'Phone’s font', family: 'system-ui' },
] as const;

export const MODES = [
  { id: 'light', name: 'Light' },
  { id: 'dark', name: 'Dark' },
  { id: 'auto', name: 'Like phone' },
] as const;

export interface Look {
  theme: (typeof THEMES)[number]['id'];
  mode: (typeof MODES)[number]['id'];
  font: (typeof FONTS)[number]['id'];
  /** Not set = rupees. */
  currency?: 'usd';
  /** Rupees for one dollar. Not set = the usual rate. */
  rate?: number;
  /** What to call her. Not set = not asked yet. Empty = no name, please. */
  name?: string;
}

const KEY = 'look';
const listeners = new Set<() => void>();
const phoneIsDark = matchMedia('(prefers-color-scheme: dark)');

const has = (list: readonly { id: string }[], id: unknown) => list.some((item) => item.id === id);

export const DEFAULT_LOOK: Look = { theme: 'pink', mode: 'auto', font: 'nunito' };

/** Keeps only choices this app knows. */
export function cleanLook(saved: any): Look {
  const look = { ...DEFAULT_LOOK };
  if (has(THEMES, saved?.theme)) look.theme = saved.theme;
  if (has(MODES, saved?.mode)) look.mode = saved.mode;
  if (has(FONTS, saved?.font)) look.font = saved.font;
  if (saved?.currency === 'usd') look.currency = 'usd';
  if (isRate(saved?.rate)) look.rate = saved.rate;
  if (typeof saved?.name === 'string') look.name = cleanName(saved.name);
  return look;
}

function load(): Look {
  try {
    return cleanLook(JSON.parse(localStorage.getItem(KEY) ?? '{}'));
  } catch {
    // Nothing usable saved.
    return { ...DEFAULT_LOOK };
  }
}

let look = load();
export const getLook = () => look;

function apply() {
  showMoneyIn(look.currency ?? 'inr', look.rate ?? USUAL_RATE);
  const root = document.documentElement;
  const dark = look.mode === 'dark' || (look.mode === 'auto' && phoneIsDark.matches);
  root.dataset.theme = look.theme;
  root.dataset.mode = dark ? 'dark' : 'light';
  root.style.setProperty('--font', FONTS.find((f) => f.id === look.font)!.family);
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', dark ? '#33292c' : THEMES.find((t) => t.id === look.theme)!.bar);
}

export function startLook() {
  apply();
  phoneIsDark.addEventListener('change', apply);
}

export const changeLook = (change: Partial<Look>) => setLook({ ...look, ...change });

/** Replaces every choice, including ones the new look doesn't mention. */
export function setLook(next: Look) {
  look = { ...next };
  apply();
  try {
    localStorage.setItem(KEY, JSON.stringify(look));
  } catch {
    // Storage is blocked: the look still changes until the app is closed.
  }
  listeners.forEach((tell) => tell());
}

export function useLook(): Look {
  return useSyncExternalStore(
    (tell) => {
      listeners.add(tell);
      return () => listeners.delete(tell);
    },
    () => look,
  );
}
