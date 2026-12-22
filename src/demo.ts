// Made-up entries for trying out Home. Only offered while developing; never in the real app.
import { db, type Transaction } from './db';
import { addDays, monthOf, shiftMonth, today } from './lib/dates';

const PREFIX = 'demo-';

export async function addDemo() {
  const thisMonth = monthOf(today());
  const rows: Transaction[] = [];
  const add = (
    month: string,
    kind: Transaction['kind'],
    rupees: number,
    categoryId: string | null,
    payee: string,
    day?: number,
  ) => {
    const i = rows.length;
    const wanted = addDays(`${month}-01`, day ? day - 1 : i % 27);
    rows.push({
      id: PREFIX + i,
      date: wanted > today() ? today() : wanted,
      amountPaise: rupees * 100,
      kind,
      categoryId,
      payee,
      note: '',
      source: 'bank',
    });
  };

  add(thisMonth, 'credit', 65000, null, 'Test Salary');
  add(thisMonth, 'spend', 15000, 'home', 'Test Rent');
  add(thisMonth, 'spend', 4250, 'groceries', 'Test Supermarket');
  add(thisMonth, 'spend', 1875, 'groceries', 'Test Vegetable Shop');
  add(thisMonth, 'spend', 3120, 'food', 'Test Restaurant');
  add(thisMonth, 'spend', 2499, 'clothes', 'Test Boutique');
  add(thisMonth, 'spend', 899, 'beauty', 'Test Beauty Store');
  add(thisMonth, 'spend', 1200, null, 'Test Person');
  add(thisMonth, 'refund', 400, null, 'Test Shop refund');
  add(thisMonth, 'cashback', 25, null, 'Test cashback');
  add(thisMonth, 'atm', 2000, null, 'Test ATM');
  add(shiftMonth(thisMonth, -1), 'credit', 20000, null, 'Test Salary');
  add(shiftMonth(thisMonth, -1), 'spend', 23500, 'travel', 'Test Flights');
  add(thisMonth, 'spend', 799, 'other', 'Amazon', 5);
  add(shiftMonth(thisMonth, -1), 'spend', 1299, 'other', 'Amazon', 25);
  add(shiftMonth(thisMonth, -1), 'refund', 1299, null, 'Amazon refund', 29);
  for (const [back, rupees] of [[2, 19800], [3, 26400], [4, 15250], [5, 21900]]) {
    add(shiftMonth(thisMonth, -back), 'credit', 40000, null, 'Test Salary');
    add(shiftMonth(thisMonth, -back), 'spend', rupees, 'home', 'Test Rent');
  }
  await db.transactions.bulkPut(rows);
}

export async function removeDemo() {
  await db.transactions.where('id').startsWith(PREFIX).delete();
}
