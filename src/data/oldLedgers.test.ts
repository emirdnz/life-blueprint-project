import Dexie from 'dexie';
import { beforeEach, expect, it } from 'vitest';
import { demoLedger } from '@/domain/demo';
import { findOldLedgers, markMoved } from './oldLedgers';

beforeEach(() => localStorage.clear());

/** A database exactly as the version before the server left it. */
async function leaveBehind(name: string) {
  const db = new Dexie(name);
  db.version(1).stores({
    meta: 'key',
    accounts: 'id, order',
    categories: 'id, order',
    transactions: 'id, date, accountId, status',
  });
  const { meta, accounts, categories, transactions } = demoLedger('2026-12-05', 'tr');
  await db.table('meta').put({ key: 'ledger', value: meta });
  await db.table('accounts').bulkPut(accounts);
  await db.table('categories').bulkPut(categories);
  await db.table('transactions').bulkPut(transactions);
  db.close();
  return transactions.length;
}

it('finds the ledgers of the version before the server, and leaves them in place', async () => {
  expect(await findOldLedgers()).toEqual([]);
  expect(await Dexie.exists('finans-defterim')).toBe(false);

  const count = await leaveBehind('finans-defterim-kiwi');
  await leaveBehind('finans-defterim');
  localStorage.setItem(
    'fd.users',
    JSON.stringify([
      { name: 'kiwi', ledger: 'user:kiwi', salt: 's', hash: 'h' },
      { name: 'gone', ledger: 'user:gone', salt: 's', hash: 'h' },
      7,
      null,
    ]),
  );
  const found = await findOldLedgers();
  expect(found.map((l) => [l.name, l.snapshot.transactions.length])).toEqual([
    ['kiwi', count],
    ['', count],
  ]);
  markMoved(found[0]!);
  expect((await findOldLedgers()).map((l) => l.db)).toEqual(['finans-defterim']);
  expect(await Dexie.exists('finans-defterim-kiwi')).toBe(true);
});

it('survives broken storage', async () => {
  localStorage.setItem('fd.users', '{oops');
  localStorage.setItem('fd.movedLedgers', '3');
  await expect(findOldLedgers()).resolves.toBeInstanceOf(Array);
});
