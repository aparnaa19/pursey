import { mdiBankTransfer, mdiCashMultiple, mdiCashRefund, mdiSale, mdiTrayArrowDown } from '@mdi/js';
import type { TransactionKind } from './db';

/** How money that is not spending is named and drawn. */
export const KINDS: Record<Exclude<TransactionKind, 'spend'>, { label: string; list: string; icon: string; colour?: string }> = {
  credit: { label: 'Credited', list: 'Credited', icon: mdiTrayArrowDown, colour: '#4fae88' },
  refund: { label: 'Refund', list: 'Refunds', icon: mdiCashRefund, colour: '#4fae88' },
  cashback: { label: 'Cashback', list: 'Cashback', icon: mdiSale, colour: '#4fae88' },
  atm: { label: 'Moved to cash', list: 'Moved to cash', icon: mdiCashMultiple },
  not_spending: { label: 'Self transfer', list: 'Self transfers', icon: mdiBankTransfer },
};
