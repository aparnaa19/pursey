// Being logged in means this phone is linked to a copy in her Google Drive.
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { BadCopy, takeItems } from './backup';
import { DEFAULT_CATEGORIES, db } from './db';
import { googleReady, GoogleProblem, signIn, signOut, type Returned } from './google';
import { sameItems } from './lib/merge';
import { setLook, DEFAULT_LOOK } from './look';
import { link, needsSaving, syncNow } from './sync';
import { setUploaded } from './uploaded';

// Only while Google isn't set up: lets us try the app without logging in.
const TRYING = 'without-google';

export function useAccount() {
  const linked = useLiveQuery(async () => (await link()) !== null);
  const [trying, setTrying] = useState(() => !googleReady && localStorage.getItem(TRYING) === '1');
  return {
    /** undefined while we find out */
    loggedIn: trying || linked,
    tryWithout(on: boolean) {
      if (on) localStorage.setItem(TRYING, '1');
      else localStorage.removeItem(TRYING);
      setTrying(on);
    },
  };
}

const welcome = ({ found, payments }: { found: boolean; payments: number }) =>
  found ? `Welcome back! ${payments} ${payments === 1 ? 'payment' : 'payments'} here` : 'You’re all set!';

/** Returns what to say once she is in. */
export async function logIn(): Promise<string> {
  await signIn('login');
  return welcome(await syncNow());
}

export const why = (e: unknown, otherwise: string) =>
  e instanceof GoogleProblem || e instanceof BadCopy ? e.message : otherwise;

export const STILL_IN = 'You’re still logged in and nothing was removed.';

/** Finishes what she was doing before the phone went to Google's page. Returns what to say. */
export async function finish({ purpose, problem }: Returned): Promise<string> {
  try {
    if (problem) throw new GoogleProblem(problem);
    if (purpose === 'login') return welcome(await syncNow());
    if (purpose === 'logout') {
      await logOut();
      return '';
    }
    await syncNow();
    return 'All backed up!';
  } catch (e) {
    const reason = why(e, 'That didn’t work. Please try again.');
    return purpose === 'logout' ? `${STILL_IN} ${reason}` : reason;
  }
}

/** Saves everything to her Google Drive first. Only when that has worked is this phone cleared. */
export async function logOut(): Promise<void> {
  const account = await link();
  if (!account) return;
  await signIn('logout', account.email);
  await syncNow();
  // Something may have been added while the first save was running.
  if (await needsSaving()) await syncNow();
  await db.transaction('rw', db.transactions, db.categories, db.rules, db.files, db.sync, async () => {
    const saved = await db.sync.get('google');
    if (!saved || !sameItems(saved.items, await takeItems())) throw new GoogleProblem('Something just changed. Please try again.');
    await Promise.all([db.transactions.clear(), db.categories.clear(), db.rules.clear(), db.files.clear(), db.sync.clear()]);
    await db.categories.bulkAdd(DEFAULT_CATEGORIES);
  });
  setUploaded([]);
  setLook(DEFAULT_LOOK);
  signOut();
}
