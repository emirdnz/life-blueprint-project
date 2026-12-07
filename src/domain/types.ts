/**
 * Core ledger model. Pure data — no storage, no UI.
 *
 * Money is stored as an integer number of minor units (kuruş, cents): 1.240,50 TL → 124050.
 * Floating point never touches stored amounts.
 */
export type Id = string;
/** Calendar day without time: `YYYY-MM-DD`. */
export type IsoDate = string;
/** Integer amount in minor units (×100). */
export type Minor = number;

/**
 * `loan`: money owed to a bank; its balance is normally below zero.
 * `person`: money lent to or borrowed from someone — above zero they owe you, below zero you owe them.
 */
export type AccountKind = 'cash' | 'bank' | 'card' | 'savings' | 'loan' | 'person';

export interface Account {
  id: Id;
  name: string;
  kind: AccountKind;
  /** Balance on the day the account was added to the ledger. */
  openingBalance: Minor;
  order: number;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type CategoryKind = 'income' | 'expense';

export interface Category {
  id: Id;
  kind: CategoryKind;
  /** Built-in categories are translated through their key; user categories carry a name. */
  key?: string;
  name?: string;
  icon: string;
  order: number;
  archived: boolean;
}

export type TransactionKind = 'income' | 'expense' | 'transfer';
/** `planned`: expected but not happened yet. It shapes the forecast, not the balance. */
export type TransactionStatus = 'done' | 'planned';

/** Repeats and instalments are stored as ordinary transactions that share a series. */
export interface SeriesInfo {
  id: Id;
  /** Position in the series, from 1. */
  index: number;
  count: number;
  /** `split`: one purchase paid in instalments · `repeat`: the same payment again. */
  mode: 'repeat' | 'split';
}

export interface Transaction {
  id: Id;
  kind: TransactionKind;
  /** Always positive; the kind decides the direction. */
  amount: Minor;
  accountId: Id;
  /** Transfers only: the receiving account. */
  toAccountId?: Id;
  categoryId?: Id;
  date: IsoDate;
  status: TransactionStatus;
  note: string;
  series?: SeriesInfo;
  /** Money put toward (or taken back from) a saving goal. */
  goalId?: Id;
  createdAt: string;
  updatedAt: string;
}

/** A monthly spending limit for one expense category: an envelope. */
export interface Budget {
  categoryId: Id;
  amount: Minor;
}

/** Something to save for. Its progress is the money moved toward it (transfers tagged with it). */
export interface Goal {
  id: Id;
  name: string;
  target: Minor;
  due?: IsoDate;
  createdAt: string;
}

export interface LedgerMeta {
  currency: string;
  createdAt: string;
  budgets?: Budget[];
  goals?: Goal[];
  /** Demo only: the day its data was generated, so it can be refreshed the next day. */
  seededOn?: IsoDate;
}

export interface LedgerSnapshot {
  /** The app's first name. It stays, like the names of the device databases, so old data still opens. */
  app: 'finans-defterim';
  version: 1;
  exportedAt: string;
  meta: LedgerMeta;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
}
