import { toIso } from './dates';
import type { Account, Id, IsoDate, Minor, Transaction } from './types';

/** The day an account joined the ledger, in local time: its opening balance is the money on that day. */
export const accountStart = (account: Account): IsoDate => toIso(new Date(account.createdAt));

/**
 * Balance of every account from its opening balance and the done transactions up to `asOf`.
 * Entries dated before the account joined the ledger are history (someone filling in the year
 * when they start): the opening balance already holds them, so they show in lists and reports
 * but do not move the balance again.
 */
export function accountBalances(
  accounts: readonly Account[],
  transactions: readonly Transaction[],
  asOf?: IsoDate,
): Map<Id, Minor> {
  const balances = new Map<Id, Minor>(accounts.map((a) => [a.id, a.openingBalance]));
  const since = new Map<Id, IsoDate>(accounts.map((a) => [a.id, accountStart(a)]));
  const add = (id: Id | undefined, date: IsoDate, value: Minor) => {
    if (id === undefined || !balances.has(id) || date < (since.get(id) ?? '')) return;
    balances.set(id, (balances.get(id) ?? 0) + value);
  };
  for (const tx of transactions) {
    if (tx.status !== 'done' || (asOf !== undefined && tx.date > asOf)) continue;
    if (tx.kind === 'income') add(tx.accountId, tx.date, tx.amount);
    else if (tx.kind === 'expense') add(tx.accountId, tx.date, -tx.amount);
    else {
      add(tx.accountId, tx.date, -tx.amount);
      add(tx.toAccountId, tx.date, tx.amount - (tx.postponed?.interest ?? 0));
    }
  }
  return balances;
}

export function sumBalances(
  accounts: readonly Account[],
  balances: ReadonlyMap<Id, Minor>,
  include: (account: Account) => boolean = (a) => !a.archived,
): Minor {
  return accounts.filter(include).reduce((sum, a) => sum + (balances.get(a.id) ?? 0), 0);
}

export interface PeriodSummary {
  income: Minor;
  expense: Minor;
  /** Loan instalments paid: a transfer, but money that leaves the pocket for good. */
  debt: Minor;
  /** income − expense − debt */
  net: Minor;
  count: number;
}

/**
 * Money in and out between two days (inclusive). Transfers only move money — except a payment into
 * a loan account, which counts as money out when `accounts` are given.
 */
export function periodSummary(
  transactions: readonly Transaction[],
  from: IsoDate,
  to: IsoDate,
  accounts: readonly Account[] = [],
): PeriodSummary {
  const loans = new Set(accounts.filter((a) => a.kind === 'loan').map((a) => a.id));
  let income = 0;
  let expense = 0;
  let debt = 0;
  let count = 0;
  for (const tx of transactions) {
    if (tx.status !== 'done' || tx.date < from || tx.date > to) continue;
    count += 1;
    if (tx.kind === 'income') income += tx.amount;
    else if (tx.kind === 'expense') expense += tx.amount;
    else if (isDebtPayment(tx, loans)) debt += tx.amount;
    else expense += tx.postponed?.interest ?? 0;
  }
  return { income, expense, debt, net: income - expense - debt, count };
}

export const isDebtPayment = (tx: Transaction, loans: ReadonlySet<Id>): boolean =>
  tx.kind === 'transfer' &&
  tx.toAccountId !== undefined &&
  loans.has(tx.toAccountId) &&
  !loans.has(tx.accountId);

/** Money in is positive, money out negative; a transfer keeps its plain amount. */
export const signedAmount = (tx: Transaction): Minor =>
  tx.kind === 'expense' ? -tx.amount : tx.amount;
