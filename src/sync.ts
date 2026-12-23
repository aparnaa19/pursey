// Keeps this phone and the copy in her Google Drive the same.
import { liveQuery } from 'dexie';
import { bringIn, countPayments, fromText, numberOf, takeItems, toText } from './backup';
import { db } from './db';
import { findCopy, googleReady, GoogleProblem, saveCopy, signedIn, whoIsIt } from './google';
import { firstName } from './lib/hello';
import { sameItems, withoutGone } from './lib/merge';
import { changeLook, getLook } from './look';

export const link = async () => {
  return (await db.sync.get('google')) ?? null;
};

/** Linked to Google, with changes the copy doesn't have yet. */
export async function needsSaving(): Promise<boolean> {
  const saved = await link();
  return saved !== null && !sameItems(saved.items, await takeItems());
}

let running: Promise<{ found: boolean; payments: number }> | null = null;

/** Sign in first. `found` is false if this Gmail had no copy yet. */
export function syncNow() {
  running ??= run().finally(() => { running = null; });
  return running;
}

async function run() {
  const last = await db.sync.get('google');
  const file = await findCopy();
  const copy = file && fromText(file.text);
  // A different file means a different Gmail: what we last had in common no longer applies.
  const sameFile = last && last.fileId === file?.id;
  const base = sameFile ? last.items : undefined;
  let number = copy ? numberOf(file!.text) : 0;
  if (sameFile && number < (last.number ?? 0)) {
    throw new GoogleProblem('Google is still catching up. Nothing was lost. Please try again in a minute.');
  }
  const items = await bringIn(copy ?? {}, base);
  const who = await whoIsIt();
  // Only until she has a name here, so one she typed herself is never replaced.
  if (getLook().name === undefined && who.name) {
    changeLook({ name: firstName(who.name) });
    items.look = { ...getLook() };
  }
  const unchanged = copy && sameItems(copy, items);
  if (!unchanged) number++;
  const fileId = unchanged ? file!.id : await saveCopy(toText(items, number), file?.id);
  const email = who.email || (base && last?.email) || '';
  await db.sync.put({ id: 'google', fileId, items: withoutGone(items), email, at: Date.now(), number });
  return { found: copy !== null, payments: countPayments(items) };
}

/** While she is signed in, save a few seconds after each change. */
export function startAutoSave(): () => void {
  if (!googleReady) return () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  const watching = liveQuery(needsSaving).subscribe({
    next: (needed) => {
      clearTimeout(timer);
      // If it fails, Home keeps showing "Back up now".
      if (needed && signedIn()) timer = setTimeout(() => void syncNow().catch(() => {}), 4000);
    },
    error: () => {},
  });
  return () => {
    clearTimeout(timer);
    watching.unsubscribe();
  };
}
