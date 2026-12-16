import { withBuiltIns } from '@/domain/categories';
import type { LedgerMeta, LedgerSnapshot } from '@/domain/types';
import type { LedgerData, LedgerId, LedgerRepository } from '../repository';
import type { RecordKind } from '../sync/protocol';
import { changedMetaRecords, readRecords } from '../sync/records';
import { LedgerDb } from './db';

export const dbNameOf = (id: LedgerId): string => `finans-defterim-${id.replace(':', '-')}`;

/**
 * The ledger on this device. Except in the demo, every write also notes in the outbox, in the same
 * transaction, what the server has to hear about; `onWrite` is called once it is saved.
 */
export function createLocalRepository(
  id: LedgerId,
  db = new LedgerDb(dbNameOf(id)),
  onWrite: () => void = () => {},
): LedgerRepository {
  const tables = [db.meta, db.accounts, db.categories, db.transactions];

  const note = async (changed: ReadonlyArray<{ kind: RecordKind; id: string }>) => {
    if (id === 'demo') return;
    const at = new Date().toISOString();
    const seen = (await db.cursor.get('cursor'))?.rev ?? 0;
    await db.outbox.bulkPut(
      changed.map((c) => ({ kind: c.kind, id: c.id, at, seen, stamp: crypto.randomUUID() })),
    );
  };
  const noteAll = (kind: RecordKind, changed: ReadonlyArray<{ id: string }>) =>
    note(changed.map((c) => ({ kind, id: c.id })));
  const write = async <T>(work: () => Promise<T>): Promise<T> => {
    const result = await db.transaction('rw', [...tables, db.outbox, db.cursor], work);
    onWrite();
    return result;
  };

  const load = async (): Promise<LedgerData> => {
    const [meta, accounts, categories, stored] = await Promise.all([
      db.meta.get('ledger'),
      db.accounts.orderBy('order').toArray(),
      db.categories.orderBy('order').toArray(),
      db.transactions.toArray(),
    ]);
    // An account deleted on one device can leave behind an entry made on another one before they
    // met. It is left out, not deleted: if the account comes back, so does the entry.
    const known = new Set(accounts.map((a) => a.id));
    const transactions = stored.filter(
      (t) => known.has(t.accountId) && (t.toAccountId === undefined || known.has(t.toAccountId)),
    );
    return {
      meta: meta?.value,
      accounts,
      categories: meta ? withBuiltIns(categories) : categories,
      transactions,
    };
  };

  return {
    id,
    load,
    updateMeta(change) {
      return write(async () => {
        const before = (await db.meta.get('ledger'))?.value;
        const value: LedgerMeta = change(before);
        await db.meta.put({ key: 'ledger', value });
        await note(changedMetaRecords(before, value));
      });
    },
    putAccounts(accounts) {
      return write(async () => {
        await db.accounts.bulkPut(accounts);
        await noteAll('account', accounts);
      });
    },
    removeAccount(accountId) {
      return write(async () => {
        const account = await db.accounts.get(accountId);
        if (!account) return undefined;
        const transactions = await db.transactions
          .filter((t) => t.accountId === accountId || t.toAccountId === accountId)
          .toArray();
        await db.transactions.bulkDelete(transactions.map((t) => t.id));
        await db.accounts.delete(accountId);
        await noteAll('transaction', transactions);
        await noteAll('account', [account]);
        return { account, transactions };
      });
    },
    putCategories(categories) {
      return write(async () => {
        await db.categories.bulkPut(categories);
        await noteAll('category', categories);
      });
    },
    putTransactions(transactions) {
      return write(async () => {
        await db.transactions.bulkPut(transactions);
        await noteAll('transaction', transactions);
      });
    },
    removeTransaction(transactionId) {
      return write(async () => {
        const transaction = await db.transactions.get(transactionId);
        if (!transaction) return undefined;
        await db.transactions.delete(transactionId);
        await noteAll('transaction', [transaction]);
        return transaction;
      });
    },
    async exportSnapshot(): Promise<LedgerSnapshot> {
      const data = await load();
      return {
        app: 'finans-defterim',
        version: 1,
        exportedAt: new Date().toISOString(),
        meta: data.meta ?? { currency: 'TRY', createdAt: new Date().toISOString() },
        accounts: data.accounts,
        categories: data.categories,
        transactions: data.transactions,
      };
    },
    replaceWith(snapshot) {
      return write(async () => {
        const before = await readRecords(db);
        for (const table of tables) await table.clear();
        await db.meta.put({ key: 'ledger', value: snapshot.meta });
        await db.accounts.bulkAdd(snapshot.accounts);
        await db.categories.bulkAdd(snapshot.categories);
        await db.transactions.bulkAdd(snapshot.transactions);
        await note(before);
        await note(await readRecords(db));
      });
    },
  };
}
