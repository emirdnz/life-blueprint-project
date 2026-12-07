import { accountBalances, sumBalances } from './balances';
import { addDaysIso, daysBetween, monthEnd } from './dates';
import type { Account, Category, Id, IsoDate, Minor, Transaction } from './types';

/** Savings and archived accounts are not money you spend day to day. */
export const isSpendable = (account: Account): boolean =>
  !account.archived &&
  account.kind !== 'savings' &&
  account.kind !== 'loan' &&
  account.kind !== 'person';

/** A planned item whose day has passed is still expected — it counts as due today. */
export const effectiveDate = (tx: Transaction, today: IsoDate): IsoDate =>
  tx.status === 'planned' && tx.date < today ? today : tx.date;

/** How a transaction moves the spendable total (money moved into savings leaves it). */
export function spendableFlow(tx: Transaction, spendable: ReadonlySet<Id>): Minor {
  if (tx.kind === 'income') return spendable.has(tx.accountId) ? tx.amount : 0;
  if (tx.kind === 'expense') return spendable.has(tx.accountId) ? -tx.amount : 0;
  const into = tx.toAccountId !== undefined && spendable.has(tx.toAccountId) ? tx.amount : 0;
  const out = spendable.has(tx.accountId) ? tx.amount : 0;
  return into - out;
}

export interface ProjectionPoint {
  date: IsoDate;
  /** Spendable balance at the end of the day if every plan happens. */
  balance: Minor;
  events: Transaction[];
}

/** Day-by-day spendable balance for the next `days` days, today included. */
export function project(
  accounts: readonly Account[],
  transactions: readonly Transaction[],
  today: IsoDate,
  days: number,
): ProjectionPoint[] {
  const spendable = new Set(accounts.filter(isSpendable).map((a) => a.id));
  let balance = sumBalances(accounts, accountBalances(accounts, transactions, today), isSpendable);
  const byDay = new Map<IsoDate, Transaction[]>();
  for (const tx of transactions) {
    if (tx.status !== 'planned') continue;
    const day = effectiveDate(tx, today);
    byDay.set(day, [...(byDay.get(day) ?? []), tx]);
  }
  // Done transactions dated in the future (rare, e.g. a scheduled bank order) also land on their day.
  for (const tx of transactions) {
    if (tx.status === 'done' && tx.date > today) {
      byDay.set(tx.date, [...(byDay.get(tx.date) ?? []), tx]);
    }
  }
  const points: ProjectionPoint[] = [];
  for (let i = 0; i < days; i += 1) {
    const date = addDaysIso(today, i);
    const events = byDay.get(date) ?? [];
    for (const tx of events) balance += spendableFlow(tx, spendable);
    points.push({ date, balance, events });
  }
  return points;
}

export interface SafeToSpend {
  /** What can be spent per day until payday without missing a planned payment. */
  daily: Minor;
  /** Spendable money left after the planned payments before payday. */
  available: Minor;
  /** Money in spendable accounts right now. */
  spendable: Minor;
  /** Planned payments due before payday (overdue ones included). */
  committed: Minor;
  /** Days from today until payday (or the month's end), at least 1. */
  days: number;
  /** Payday, or the day after the month ends when no salary is planned. */
  until: IsoDate;
  /** The planned salary that ends the period, if there is one. */
  nextIncome?: Transaction;
}

/**
 * The answer to "how much can I spend today?": the money in spendable accounts, minus the planned
 * payments before payday, spread over the days until then. Planned income is never counted before
 * it arrives, and only the salary ends the period — a small expected payment must not make the
 * daily amount look bigger than it is.
 */
export function safeToSpend(
  accounts: readonly Account[],
  transactions: readonly Transaction[],
  categories: readonly Category[],
  today: IsoDate,
): SafeToSpend {
  const spendableIds = new Set(accounts.filter(isSpendable).map((a) => a.id));
  const spendable = sumBalances(
    accounts,
    accountBalances(accounts, transactions, today),
    isSpendable,
  );

  const salary = new Set(categories.filter((c) => c.key === 'salary').map((c) => c.id));
  const nextIncome = transactions
    .filter((tx) => tx.status === 'planned' && tx.kind === 'income' && tx.date > today)
    .filter(
      (tx) =>
        spendableIds.has(tx.accountId) && tx.categoryId !== undefined && salary.has(tx.categoryId),
    )
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const until = nextIncome?.date ?? addDaysIso(monthEnd(today), 1);
  const days = Math.max(1, daysBetween(today, until));

  let committed = 0;
  for (const tx of transactions) {
    if (tx.status !== 'planned' || effectiveDate(tx, today) >= until) continue;
    const flow = spendableFlow(tx, spendableIds);
    if (flow < 0) committed += -flow;
  }
  const available = spendable - committed;
  return {
    daily: available > 0 ? Math.floor(available / days) : 0,
    available,
    spendable,
    committed,
    days,
    until,
    nextIncome,
  };
}
