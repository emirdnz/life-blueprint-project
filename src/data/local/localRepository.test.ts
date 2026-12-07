import { describe, expect, it } from 'vitest';
import { demoLedger } from '@/domain/demo';
import { LedgerDb } from './db';
import { createLocalRepository } from './localRepository';

let n = 0;
const freshRepo = () => createLocalRepository('demo', new LedgerDb(`test-db-${(n += 1)}`));

describe('local repository', () => {
  it('round-trips a whole ledger', async () => {
    const repo = freshRepo();
    const snapshot = demoLedger('2026-12-05', 'tr');
    await repo.replaceWith(snapshot);
    const data = await repo.load();
    expect(data.meta?.currency).toBe('TRY');
    expect(data.accounts.map((a) => a.id)).toEqual([
      'acc-cash',
      'acc-bank',
      'acc-card',
      'acc-savings',
      'acc-loan',
      'acc-person',
    ]);
    expect(data.transactions).toHaveLength(snapshot.transactions.length);
    const exported = await repo.exportSnapshot();
    expect(exported.transactions).toHaveLength(snapshot.transactions.length);
  });

  it('removes an account with its transactions and gives them back for undo', async () => {
    const repo = freshRepo();
    await repo.replaceWith(demoLedger('2026-12-05', 'en'));
    const removed = await repo.removeAccount('acc-cash');
    expect(removed?.transactions.length).toBeGreaterThan(0);
    const after = await repo.load();
    expect(after.accounts.some((a) => a.id === 'acc-cash')).toBe(false);
    expect(after.transactions.some((t) => t.accountId === 'acc-cash')).toBe(false);
    await repo.putAccounts([removed!.account]);
    await repo.putTransactions(removed!.transactions);
    expect((await repo.load()).transactions).toHaveLength(
      after.transactions.length + removed!.transactions.length,
    );
  });
});
