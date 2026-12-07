import { seedCategories } from './categories';
import type { Account, Transaction } from './types';

const stamp = '2026-01-01T00:00:00.000Z';

export const categories = seedCategories();

export function account(partial: Partial<Account> & Pick<Account, 'id'>): Account {
  return {
    name: partial.id,
    kind: 'bank',
    openingBalance: 0,
    order: 0,
    archived: false,
    createdAt: stamp,
    updatedAt: stamp,
    ...partial,
  };
}

let counter = 0;
export function tx(
  partial: Partial<Transaction> & Pick<Transaction, 'kind' | 'amount' | 'date'>,
): Transaction {
  counter += 1;
  return {
    id: `t${counter}`,
    accountId: 'bank',
    status: 'done',
    note: '',
    createdAt: stamp,
    updatedAt: stamp,
    ...partial,
  };
}
