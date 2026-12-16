import type {
  Account,
  Category,
  Id,
  LedgerMeta,
  LedgerSnapshot,
  Transaction,
} from '@/domain/types';

/**
 * Every ledger lives in a store of its own, so the demo never touches real data. An account's ledger is
 * `account:<name>`: a copy on this device that follows the server (see `sync/`).
 */
export type LedgerId = 'demo' | `account:${string}`;

export interface LedgerData {
  meta: LedgerMeta | undefined;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
}

/**
 * Everything the screens need from storage. It is always the device's own IndexedDB, so the app works
 * without a connection; syncing with the server happens behind it.
 */
export interface LedgerRepository {
  readonly id: LedgerId;
  load(): Promise<LedgerData>;
  /** Changes the currency, envelopes or goals, starting from their latest state. */
  updateMeta(change: (meta: LedgerMeta | undefined) => LedgerMeta): Promise<void>;
  putAccounts(accounts: Account[]): Promise<void>;
  /** Removes the account and every transaction that touches it; returns them so it can be undone. */
  removeAccount(id: Id): Promise<{ account: Account; transactions: Transaction[] } | undefined>;
  putCategories(categories: Category[]): Promise<void>;
  putTransactions(transactions: Transaction[]): Promise<void>;
  removeTransaction(id: Id): Promise<Transaction | undefined>;
  exportSnapshot(): Promise<LedgerSnapshot>;
  replaceWith(snapshot: LedgerSnapshot): Promise<void>;
}
