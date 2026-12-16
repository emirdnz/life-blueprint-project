import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { settleAdvances, toStored } from '@/domain/advances';
import { accountBalances } from '@/domain/balances';
import { OWN_CATEGORY_ICON, seedCategories } from '@/domain/categories';
import { todayIso } from '@/domain/dates';
import type {
  Account,
  AccountKind,
  Category,
  CategoryKind,
  Id,
  LedgerMeta,
  LedgerSnapshot,
  Minor,
  Transaction,
} from '@/domain/types';
import { ServerError } from './account';
import { carryOver } from './carryOver';
import { markMoved, type OldLedger } from './oldLedgers';
import { currentSyncer, repositoryFor, seedDemo, useLedgerId } from './session';
import type { LedgerData, LedgerId } from './repository';

export const ledgerKey = (id: LedgerId) => ['ledger', id] as const;

/** A change to the envelopes or goals in the ledger's meta record. */
export type MetaChange = Partial<
  Pick<LedgerMeta, 'budgets' | 'goals' | 'salary' | 'workDays' | 'notes'>
>;

export function useLedgerQuery() {
  const id = useLedgerId();
  return useQuery({
    queryKey: ledgerKey(id),
    queryFn: async (): Promise<LedgerData> => {
      const repo = repositoryFor(id);
      if (id === 'demo') {
        const current = await repo.load();
        // The demo is regenerated each day so its dates always sit around today.
        if (current.meta?.seededOn !== todayIso()) await seedDemo();
      }
      return repo.load();
    },
    staleTime: Infinity,
  });
}

/** The open ledger with the numbers every screen needs, computed once per change. */
export function useLedger() {
  const query = useLedgerQuery();
  const today = todayIso();
  const view = useMemo(() => {
    if (!query.data) return undefined;
    const { meta, accounts, categories, transactions } = query.data;
    return {
      today,
      currency: meta?.currency ?? 'TRY',
      hasLedger: meta !== undefined,
      accounts,
      activeAccounts: accounts.filter((a) => !a.archived),
      categories,
      // A planned salary shows what is still to come, after the advances already taken.
      transactions: settleAdvances(transactions, categories, today),
      budgets: meta?.budgets ?? [],
      goals: meta?.goals ?? [],
      salary: meta?.salary,
      workDays: meta?.workDays ?? [],
      notes: meta?.notes ?? [],
      balances: accountBalances(accounts, transactions, today),
      accountById: new Map(accounts.map((a) => [a.id, a])),
      categoryById: new Map(categories.map((c) => [c.id, c])),
    };
  }, [query.data, today]);
  return { ...query, view };
}

export type LedgerView = NonNullable<ReturnType<typeof useLedger>['view']>;

const now = () => new Date().toISOString();
export const newId = () => crypto.randomUUID();

/** Picks the account an entry goes to when the user did not say: income → bank, spending → first everyday account. */
export function defaultAccountFor(
  kind: Transaction['kind'],
  accounts: readonly Account[],
): Account | undefined {
  const active = accounts.filter((a) => !a.archived).sort((a, b) => a.order - b.order);
  const everyday = active.filter(
    (a) => a.kind !== 'savings' && a.kind !== 'loan' && a.kind !== 'person',
  );
  if (kind === 'income') return everyday.find((a) => a.kind === 'bank') ?? everyday[0] ?? active[0];
  return everyday[0] ?? active[0];
}

export function useLedgerActions() {
  const id = useLedgerId();
  const queryClient = useQueryClient();
  return useMemo(() => {
    const repo = repositoryFor(id);
    const key = ledgerKey(id);
    const refresh = () => queryClient.invalidateQueries({ queryKey: key });
    const patch = (update: (data: LedgerData) => LedgerData) =>
      queryClient.setQueryData<LedgerData>(key, (data) => (data ? update(data) : data));

    /**
     * Starting or replacing a whole ledger needs the server's latest state first; otherwise what
     * another device added would be mixed into it. Throws when the server cannot be reached.
     */
    const catchUp = async () => {
      const syncer = currentSyncer();
      if (syncer && !(await syncer.sync())) throw new ServerError('offline');
    };
    /** Another device may have started the ledger while this one was still asking how to. */
    const startedElsewhere = async () => {
      await catchUp();
      return (await repo.load()).meta !== undefined;
    };

    return {
      async saveTransaction(transaction: Transaction) {
        const stamped = { ...toStored(transaction), updatedAt: now() };
        patch((d) => ({
          ...d,
          transactions: [...d.transactions.filter((t) => t.id !== stamped.id), stamped],
        }));
        await repo.putTransactions([stamped]);
        await refresh();
      },
      async saveTransactions(transactions: Transaction[]) {
        const stamp = now();
        const stamped = transactions.map((t) => ({ ...toStored(t), updatedAt: stamp }));
        const ids = new Set(stamped.map((t) => t.id));
        patch((d) => ({
          ...d,
          transactions: [...d.transactions.filter((t) => !ids.has(t.id)), ...stamped],
        }));
        await repo.putTransactions(stamped);
        await refresh();
      },
      async deleteTransactions(transactionIds: Id[]) {
        const ids = new Set(transactionIds);
        patch((d) => ({ ...d, transactions: d.transactions.filter((t) => !ids.has(t.id)) }));
        const removed: Transaction[] = [];
        for (const id of transactionIds) {
          const gone = await repo.removeTransaction(id);
          if (gone) removed.push(gone);
        }
        await refresh();
        return removed;
      },
      async restoreTransactions(transactions: Transaction[]) {
        await repo.putTransactions(transactions);
        await refresh();
      },
      async deleteTransaction(transactionId: Id) {
        patch((d) => ({
          ...d,
          transactions: d.transactions.filter((t) => t.id !== transactionId),
        }));
        const removed = await repo.removeTransaction(transactionId);
        await refresh();
        return removed;
      },
      /** A category of the person's own, after the ones they already have. */
      async addCategory(kind: CategoryKind, name: string): Promise<Category> {
        const category: Category = {
          id: newId(),
          kind,
          name,
          icon: OWN_CATEGORY_ICON,
          // Orders below this belong to the built-in ones.
          order: 1000 + Math.floor(Date.now() / 1000),
          archived: false,
        };
        await repo.putCategories([category]);
        await refresh();
        return category;
      },
      async saveCategory(category: Category) {
        await repo.putCategories([category]);
        await refresh();
      },
      async saveAccount(account: Account) {
        await repo.putAccounts([{ ...account, updatedAt: now() }]);
        await refresh();
      },
      async reorderAccounts(ordered: Account[]) {
        const next = ordered.map((a, order) => ({ ...a, order }));
        patch((d) => ({
          ...d,
          accounts: [...next, ...d.accounts.filter((a) => !next.some((n) => n.id === a.id))],
        }));
        await repo.putAccounts(next);
        await refresh();
      },
      async deleteAccount(accountId: Id) {
        const removed = await repo.removeAccount(accountId);
        await refresh();
        return removed;
      },
      async restoreAccount(removed: { account: Account; transactions: Transaction[] }) {
        await repo.putAccounts([removed.account]);
        await repo.putTransactions(removed.transactions);
        await refresh();
      },
      /**
       * Budgets and goals live in the ledger's meta record. A function receives the latest record, so
       * an undo can reverse only its own change and keep the ones made after it. A list is compared
       * with the one on screen, and only the difference is saved: an envelope that has just arrived
       * from another device is not taken for a deleted one.
       */
      async patchMeta(change: MetaChange | ((meta: LedgerMeta) => MetaChange)) {
        const resolve = (meta: LedgerMeta) =>
          typeof change === 'function' ? change(meta) : change;
        const shown = queryClient.getQueryData<LedgerData>(key)?.meta;
        patch((d) => (d.meta ? { ...d, meta: { ...d.meta, ...resolve(d.meta) } } : d));
        await repo.updateMeta((latest) => {
          const meta: LedgerMeta = { currency: 'TRY', createdAt: now(), ...latest };
          if (typeof change === 'function') return { ...meta, ...change(meta) };
          const { budgets, goals, salary, workDays, notes } = change;
          return {
            ...meta,
            ...(budgets && {
              budgets: carryOver(shown?.budgets, budgets, meta.budgets, (b) => b.categoryId),
            }),
            ...(goals && { goals: carryOver(shown?.goals, goals, meta.goals, (g) => g.id) }),
            ...(salary && { salary }),
            ...(workDays && {
              workDays: carryOver(shown?.workDays, workDays, meta.workDays, (d) => d.date),
            }),
            ...(notes && { notes: carryOver(shown?.notes, notes, meta.notes, (n) => n.id) }),
          };
        });
        await refresh();
      },
      async setCurrency(currency: string) {
        await repo.updateMeta((latest) => ({ createdAt: now(), ...latest, currency }));
        await refresh();
      },
      async createLedger(input: {
        currency: string;
        accounts: ReadonlyArray<{ name: string; kind: AccountKind; balance: Minor }>;
      }) {
        if (await startedElsewhere()) return refresh();
        const stamp = now();
        await repo.replaceWith({
          app: 'finans-defterim',
          version: 1,
          exportedAt: stamp,
          meta: { currency: input.currency, createdAt: stamp },
          accounts: input.accounts.map(({ name, kind, balance }, order) => ({
            id: newId(),
            name,
            kind,
            openingBalance: balance,
            order,
            archived: false,
            createdAt: stamp,
            updatedAt: stamp,
          })),
          categories: seedCategories(),
          transactions: [],
        });
        await refresh();
      },
      /** A ledger kept on this device before there was a server becomes the account's ledger. */
      async moveIn(old: OldLedger) {
        if (await startedElsewhere()) return refresh();
        await repo.replaceWith(old.snapshot);
        markMoved(old);
        await refresh();
      },
      exportSnapshot: () => repo.exportSnapshot(),
      /** Replaces the whole ledger and returns the one before it, for Undo. */
      async replaceLedger(next: (before: LedgerSnapshot) => LedgerSnapshot) {
        await catchUp();
        const before = await repo.exportSnapshot();
        await repo.replaceWith(next(before));
        await refresh();
        return before;
      },
      /** Undo of the above: works without a connection too. */
      async putBack(before: LedgerSnapshot) {
        await repo.replaceWith(before);
        await refresh();
      },
      async resetDemo() {
        await seedDemo();
        await refresh();
      },
    };
  }, [id, queryClient]);
}
