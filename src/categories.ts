import { refreshSaved } from './choices';
import { db, newId, type Category } from './db';

export type CategoryDetails = Required<Pick<Category, 'name' | 'icon' | 'colour'>>;
export class NameTaken extends Error {}

async function checkName(name: string, except?: string): Promise<string> {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean) throw new Error('A name is needed');
  const taken = await db.categories
    .filter((c) => c.id !== except && c.name.toLowerCase() === clean.toLowerCase())
    .count();
  if (taken) throw new NameTaken();
  return clean;
}

/** Adds one of her own. Returns its id. */
export async function addCategory(details: CategoryDetails): Promise<string> {
  const id = `own-${newId()}`;
  await db.transaction('rw', db.categories, async () => {
    const name = await checkName(details.name);
    const last = await db.categories.orderBy('order').last();
    await db.categories.add({ ...details, name, id, order: (last?.order ?? 0) + 1, own: true });
  });
  // Ask the browser not to clear our data when the phone runs low on space.
  void globalThis.navigator?.storage?.persist?.().catch(() => {});
  // If it is named after a shop, that shop's payments move into it.
  await refreshSaved();
  return id;
}

export async function changeCategory(id: string, details: CategoryDetails): Promise<void> {
  await db.transaction('rw', db.categories, async () => {
    await db.categories.update(id, { ...details, name: await checkName(details.name, id) });
  });
  await refreshSaved();
}

/** Where payments go when their category is deleted. Never lost, and never deletable itself. */
export const LAST_RESORT = 'other';

export async function deleteCategory(id: string): Promise<void> {
  if (id === LAST_RESORT) throw new Error('This one stays');
  await db.transaction('rw', db.categories, db.transactions, db.rules, async () => {
    await db.transactions.filter((t) => t.categoryId === id).modify({ categoryId: LAST_RESORT });
    await db.rules.filter((r) => r.categoryId === id).modify({ categoryId: LAST_RESORT });
    await db.categories.delete(id);
  });
}
