// Every payee and number here is made up, apart from public shop names.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { addCategory, changeCategory, deleteCategory } from '../src/categories';
import { chooseCategory, refreshSaved, undecided } from '../src/choices';
import { db, type Transaction } from '../src/db';
import { addNew, toTransactions } from '../src/importer';
import { isMoneyIn, knownCategory } from '../src/lib/categorise';
import { payeeFrom } from '../src/lib/payee';

const row = (description: string, rupees = 100, date = '2026-06-05') => ({
  date, direction: 'out' as 'in' | 'out', amountPaise: rupees * 100, description, balancePaise: null,
});
const guess = (description: string) => knownCategory(toTransactions([row(description)], false)[0]);

describe('shop names from card purchases', () => {
  it.each([
    ['JEWEL-OSCO 06/04 MOBILE PURCHASE CHICAGO IL', 'Jewel-Osco'],
    ['Jewel-Osco mobile purchase', 'Jewel-Osco'],
    ['Card Purchase 06/04 Jewel-Osco 3443 Chicago IL Card 0000', 'Jewel-Osco'],
    ['Card Purchase With Pin 06/04 Jewel-Osco 3443 Chicago IL Card 0000', 'Jewel-Osco'],
    ['METRO MARKET 06/09 PURCHASE CHICAGO IL', 'Metro Market'],
    ["MCDONALD'S 06/09 PURCHASE", "Mcdonald's"],
  ])('%s -> %s', (text, name) => expect(payeeFrom(text)).toBe(name));
});

describe('known shops and clear words', () => {
  it.each([
    ['JEWEL-OSCO 06/04 MOBILE PURCHASE CHICAGO IL', 'groceries'],
    ['METRO MARKET 06/09 PURCHASE CHICAGO IL', 'groceries'],
    ['UPI/411111111111/DR/SWIGGY/HDFC/swiggy@okfake', 'food'],
    ['UPI/411111111111/DR/SWIGGY INSTAMART/HDFC/x@okfake', 'groceries'],
    ['UPI/411111111111/DR/NYKAA/HDFC/x@okfake', 'beauty'],
    ['UPI/411111111111/DR/AVENUE SUPERMARTS LTD/HDFC/x@okfake', 'groceries'],
    ['UPI/411111111111/DR/SRI FAKE MEDICALS/SBI/x@okfake', 'health'],
    ['UPI/411111111111/DR/FAKE BOUTIQUE/SBI/x@okfake', 'clothes'],
    ['UPI/411111111111/DR/FAKE BAKERY/SBI/x@okfake', 'food'],
    ['UPI/411111111111/DR/AMAZON/HDFC/x@okfake', 'shopping'],
    ['FLIPKART 06/04 PURCHASE', 'shopping'],
    ['AMAZON FRESH 06/04 PURCHASE', 'groceries'],
    ['UBER EATS 06/04 PURCHASE', 'food'],
    ['UBER TRIP 06/04 PURCHASE', 'travel'],
  ])('%s -> %s', (text, id) => expect(guess(text)).toBe(id));

  it.each([
    'UPI/411111111111/DR/TEST PERSON/HDFC/testperson@okfake',
    'UPI/411111111111/DR/OLAVU KUMAR/HDFC/x@okfake',
    'UPI/411111111111/DR/JIOTHI BAKER/HDFC/x@okfake',
    'Zelle Payment To Test Friend Abc1xyz2H93',
  ])('never guesses: %s', (text) => expect(guess(text)).toBeNull());
});

describe('her choices', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });
  const add = (...rows: ReturnType<typeof row>[]) => addNew(toTransactions(rows, false));
  const category = async (t: Transaction) => (await db.transactions.get(t.id))?.categoryId;
  const PERSON = 'UPI/411111111111/DR/TEST PERSON/HDFC/testperson@okfake';

  it('groups undecided payments by payee, biggest first', async () => {
    await add(row(PERSON, 50), row(PERSON, 70, '2026-06-06'), row('MYSTERY PLACE', 500), row('SWIGGY'));
    expect((await undecided()).map((g) => [g.payments[0].payee, g.payments.length, g.totalPaise])).toEqual([
      ['Mystery Place', 1, 50000], ['Test Person', 2, 12000],
    ]);
  });

  it('applies to every payment from that payee, and to later uploads', async () => {
    const [a, b] = await add(row(PERSON, 50), row(PERSON, 70, '2026-06-06'));
    await chooseCategory(a, 'gifts', 'all');
    expect([await category(a), await category(b)]).toEqual(['gifts', 'gifts']);
    const [later] = await add(row(PERSON, 90, '2026-07-01'));
    expect(later.categoryId).toBe('gifts');
    expect(await undecided()).toEqual([]);
  });

  it.each([
    'TARGET T-1234 06/04 PURCHASE CHICAGO IL',
    'TARGET 00098765 06/04 MOBILE PURCHASE NAPERVILLE IL',
    'Card Purchase 06/04 Target T-4321 New York NY Card 0000',
    'Card Purchase 06/04 Target Chicago IL Card 0000',
    'TARGET.COM * 06/04 PURCHASE BROOKLYN PARK MN',
  ])('asks about Target once, then knows: %s', async (later) => {
    const [first] = await add(row('TARGET 00012345 06/01 PURCHASE EVANSTON IL'));
    expect(first.categoryId).toBeNull();
    await chooseCategory(first, 'groceries', 'all');
    expect((await add(row(later, 75, '2026-07-02')))[0].categoryId).toBe('groceries');
  });

  it('knows the same shop under a new UPI ID, but not a different person', async () => {
    const [a] = await add(row('UPI/411111111111/DR/SRI FAKE TRADERS/HDFC/qr111@okfake'));
    await chooseCategory(a, 'home', 'all');
    const [same, person] = await add(
      row('UPI/422222222222/DR/SRI FAKE TRADERS/HDFC/qr222@okfake'), row('UPI/433333333333/DR/SRI FAKE/HDFC/srifake@okfake'),
    );
    expect([same.categoryId, person.categoryId]).toEqual(['home', null]);
  });

  it('does not let Uber swallow Uber Eats', async () => {
    const [uber] = await add(row('UBER 06/04 PURCHASE'));
    await chooseCategory(uber, 'gifts', 'all');
    const later = await add(row('UBER TRIP 06/05 PURCHASE'), row('UBER EATS 06/05 PURCHASE'));
    expect(later.map((t) => t.categoryId)).toEqual(['gifts', 'food']);
  });

  const look = { icon: 'bullseye', colour: '#e46b6b' };

  it('collects a shop in her own category of the same name, without asking', async () => {
    const [before] = await add(row('TARGET 00012345 06/01 PURCHASE EVANSTON IL'));
    const id = await addCategory({ name: ' Target ', ...look });
    expect(await category(before)).toBe(id);
    expect((await add(row('TARGET T-77 06/09 PURCHASE CHICAGO IL')))[0].categoryId).toBe(id);
    db.close();
    await db.open();
    await refreshSaved();
    expect(await db.categories.get(id)).toMatchObject({ name: 'Target', own: true, icon: 'bullseye' });
  });

  it('renames without losing payments, and refuses a name already used', async () => {
    const [t] = await add(row('MYSTERY PLACE'));
    const id = await addCategory({ name: 'Pets', ...look });
    await chooseCategory(t, id, 'all');
    await changeCategory(id, { name: 'My pets', ...look });
    expect(await category(t)).toBe(id);
    await expect(addCategory({ name: 'groceries', ...look })).rejects.toThrow();
    await expect(addCategory({ name: '  ', ...look })).rejects.toThrow();
  });

  it('moves payments and remembered shops to Other when a category is deleted', async () => {
    const [t] = await add(row('MYSTERY PLACE'));
    const id = await addCategory({ name: 'Pets', ...look });
    await chooseCategory(t, id, 'all');
    await deleteCategory(id);
    expect(await category(t)).toBe('other');
    expect((await add(row('MYSTERY PLACE', 5, '2026-08-01')))[0].categoryId).toBe('other');
    await expect(deleteCategory('other')).rejects.toThrow();
  });

  it('keeps a choice made under an older reading of the name', async () => {
    const [t] = toTransactions([row('Card Purchase 06/04 Target Chicago IL Card 0000')], false);
    await db.transactions.add({ ...t, payee: 'Target Chicago IL', categoryId: 'groceries' });
    await db.rules.add({ key: 'name:target chicago il', name: 'Target Chicago IL', categoryId: 'groceries' });
    await refreshSaved();
    expect((await add(row('TARGET 00012345 06/09 PURCHASE EVANSTON IL')))[0].categoryId).toBe('groceries');
  });

  it('beats the built-in list', async () => {
    const [a] = await add(row('SWIGGY'));
    expect(a.categoryId).toBe('food');
    await chooseCategory(a, 'gifts', 'all');
    await refreshSaved();
    expect(await category(a)).toBe('gifts');
  });

  it('can change one payment without changing the rest', async () => {
    const [a, b] = await add(row('SWIGGY', 50), row('SWIGGY', 70));
    await chooseCategory(a, 'gifts', 'one');
    await refreshSaved();
    expect([await category(a), await category(b)]).toEqual(['gifts', 'food']);
    await chooseCategory(b, 'other', 'all');
    expect([await category(a), await category(b)]).toEqual(['gifts', 'other']);
  });

  it('sorts payments that were saved before categories existed', async () => {
    const [t] = toTransactions([row('JEWEL-OSCO 06/04 MOBILE PURCHASE CHICAGO IL')], false);
    await db.transactions.add({ ...t, payee: 'Jewel' });
    await refreshSaved();
    expect(await db.transactions.get(t.id)).toMatchObject({ payee: 'Jewel-Osco', categoryId: 'groceries' });
    // Uploading the same file again still adds nothing.
    expect(await add(row('JEWEL-OSCO 06/04 MOBILE PURCHASE CHICAGO IL'))).toEqual([]);
  });

  const kinds = async () => (await db.transactions.toArray()).map((t) => [t.payee, t.kind, t.categoryId]).sort();
  const got = (description: string, rupees = 100, date = '2026-06-05') => ({ ...row(description, rupees, date), direction: 'in' as const });
  const BACK = 'UPI/422222222222/CR/TEST PERSON/HDFC/testperson@okfake';

  it('remembers a self transfer both ways, and can be changed back', async () => {
    const [a] = await add(row(PERSON, 50), row(PERSON, 70, '2026-06-06'), got(BACK));
    await chooseCategory(a, '=self', 'all');
    expect(await undecided()).toEqual([]);
    expect((await kinds()).map((k) => k[1])).toEqual(['not_spending', 'not_spending', 'not_spending']);
    const later = await add(row(PERSON, 90, '2026-07-01'), got(BACK, 20, '2026-07-02'));
    expect(later.map((t) => t.kind)).toEqual(['not_spending', 'not_spending']);
    await refreshSaved();
    await chooseCategory((await db.transactions.get(a.id))!, 'gifts', 'all');
    expect((await db.transactions.toArray()).filter((t) => t.kind === 'spend' && t.categoryId === 'gifts')).toHaveLength(3);
  });

  it('keeps choices about money received apart from payments to the same person', async () => {
    const [paid, received] = await add(row(PERSON), got(BACK));
    await chooseCategory(paid, 'gifts', 'all');
    expect((await db.transactions.get(received.id))?.kind).toBe('credit');
    await chooseCategory(received, '=refund', 'all');
    await refreshSaved();
    expect(await kinds()).toEqual([['Test Person', 'refund', null], ['Test Person', 'spend', 'gifts']]);
  });

  it('can move something that is not really a refund, once or every time', async () => {
    const [a, b] = await add(got('UPI/422222222222/CR/FAKE STORE REFUND/SBI'), got('UPI/422222222223/CR/FAKE STORE REFUND/SBI', 7));
    expect(a.kind).toBe('refund');
    await chooseCategory(a, 'food', 'one');
    await refreshSaved();
    expect([await db.transactions.get(a.id), await db.transactions.get(b.id)]).toMatchObject([{ kind: 'spend', categoryId: 'food' }, { kind: 'refund' }]);
    await chooseCategory(b, '=credit', 'all');
    expect((await add(got('UPI/422222222224/CR/FAKE STORE REFUND/SBI', 9)))[0].kind).toBe('credit');
    expect((await db.transactions.get(a.id))?.kind).toBe('spend');
  });
});

it('always knows whether money came in or went out, even after it is moved', () => {
  const [paid] = toTransactions([row('UPI/411111111111/DR/TEST PERSON/HDFC/x@okfake')], false);
  const [got] = toTransactions([{ ...row('UPI/411111111112/CR/TEST PERSON/HDFC/x@okfake'), direction: 'in' }], false);
  const cash = { ...paid, id: 'abc', source: 'cash' as const };
  expect([paid, { ...paid, kind: 'not_spending' as const }, got, { ...got, kind: 'not_spending' as const }, { ...got, kind: 'spend' as const }].map(isMoneyIn))
    .toEqual([false, false, true, true, true]);
  expect([cash, { ...cash, kind: 'credit' as const }].map(isMoneyIn)).toEqual([false, true]);
});
