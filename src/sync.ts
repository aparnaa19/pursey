// Keeps this phone and the copy in her Google Drive the same.
import { liveQuery } from 'dexie';
import { bringIn, countPayments, fromText, takeItems, toText } from './backup';
import { db } from './db';
import { findCopy, googleReady, saveCopy, signedIn, whoIsIt } from './google';
import { sameItems } from './lib/merge';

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
  const base = last && last.fileId === file?.id ? last.items : undefined;
  const items = copy ? await bringIn(copy, base) : await takeItems();
  const fileId = copy && sameItems(copy, items) ? file!.id : await saveCopy(toText(items), file?.id);
  const email = (await whoIsIt()) || (base && last?.email) || '';
  await db.sync.put({ id: 'google', fileId, items, email, at: Date.now() });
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
