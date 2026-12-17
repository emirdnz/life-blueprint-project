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
  /** Cards only: the day of the month the statement must be paid (1–31). */
  dueDay?: number;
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
  /** Always positive; the kind decides the direction. (Zero only when advances took a whole salary.) */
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
  /** A salary only: the advances already taken off `amount` (see `advances.ts`). */
  advance?: TakenAdvance;
  /** A payment that was put off. `interest` is the part of `amount` paid for that; it pays off no debt. */
  postponed?: { interest: Minor };
  createdAt: string;
  updatedAt: string;
}

/** Pay that came in before payday and was taken off a salary. */
export interface TakenAdvance {
  amount: Minor;
  /** The day of the last advance counted: the next salary looks only after it. */
  until: IsoDate;
  /** Advances bigger than the salary: this much is still to be taken off the next one. */
  over?: Minor;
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

/** How the pay is counted: a fixed month (Türkiye), by the day, or by the hour. */
export type PayBasis = 'monthly' | 'daily' | 'hourly';

/** What the person earns and when; Maaşım works out the month from it and the work log. */
export interface SalaryProfile {
  basis: PayBasis;
  /** Pay for one month, one day or one hour, depending on the basis. */
  rate: Minor;
  /** Day of the month the pay comes (1–31). */
  payday: number;
  /** Normal hours in a working day; turns a monthly or daily rate into an hourly one. */
  dailyHours: number;
  /** Overtime pays this many times the hourly rate (Türkiye: 1.5). */
  overtimeRate: number;
  updatedAt: string;
}

/** What a day was: worked, paid leave, sick leave, unpaid leave or a public holiday. */
export type DayKind = 'work' | 'leave' | 'sick' | 'unpaid' | 'holiday';

/** One day in the work log; the date is its id. */
export interface WorkDay {
  date: IsoDate;
  kind: DayKind;
  /** Normal hours worked that day. */
  hours: number;
  /** Overtime hours on top of the normal ones. */
  overtime: number;
  note?: string;
  updatedAt: string;
}

/** One smaller step toward a plan. */
export interface PlanStep {
  id: Id;
  text: string;
  done?: boolean;
}

/** A line in the journal: what happened on a day, or a plan for life and career. */
export interface Note {
  id: Id;
  kind: 'diary' | 'plan';
  /** A diary note: its day. A plan: its target day. */
  date: IsoDate;
  text: string;
  /** Plans only: reached. */
  done?: boolean;
  /** Diary only: what the note is about (keys from `NOTE_TAGS`). */
  tags?: string[];
  /** Plans only: the smaller steps toward it. */
  steps?: PlanStep[];
  /** Plans only: the savings goal in Bütçem that pays for it. */
  goalId?: Id;
  createdAt: string;
  updatedAt: string;
}

export interface LedgerMeta {
  currency: string;
  createdAt: string;
  budgets?: Budget[];
  goals?: Goal[];
  salary?: SalaryProfile;
  workDays?: WorkDay[];
  notes?: Note[];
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
