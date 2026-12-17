import { accountBalances, sumBalances } from './balances';
import { addDaysIso, daysBetween, monthEnd } from './dates';
import { isInstalment, sumPrincipal } from './debtPlan';
import type { Account, Category, Id, IsoDate, Minor, Transaction } from './types';

/**
 * The money you spend day to day: cash and bank. Savings put money aside; cards, loans and people
 * are debts — a card's debt leaves the pocket on its due day, not the day of the purchase.
 */
export const isSpendable = (account: Account): boolean =>
  !account.archived && (account.kind === 'cash' || account.kind === 'bank');

/** The next day a card's statement is due: this month if the day is still ahead, else next month. */
export function nextDueDate(dueDay: number, today: IsoDate): IsoDate {
  const [y, m, d] = today.split('-').map(Number) as [number, number, number];
  // Day 31 in a 30-day month is its last day.
  const dayIn = (year: number, month: number) =>
    Math.min(dueDay, new Date(year, month, 0).getDate());
  const on = (year: number, month: number) =>
    `${year}-${String(month).padStart(2, '0')}-${String(dayIn(year, month)).padStart(2, '0')}`;
  if (d <= dayIn(y, m)) return on(y, m);
  return m === 12 ? on(y + 1, 1) : on(y, m + 1);
}

/**
 * A card's current debt, as an expected payment on its due day (the month's end when none is set),
 * from the first bank or cash account. Not stored: when the person plans the payment themselves,
 * theirs is used instead. What is split into instalments or put off is paid by those; only the rest
 * is due. Spending after a payment was put off is added to that payment, on its new day.
 */
export function cardPayments(
  accounts: readonly Account[],
  transactions: readonly Transaction[],
  today: IsoDate,
): Transaction[] {
  const from =
    accounts.find((a) => isSpendable(a) && a.kind === 'bank') ?? accounts.find(isSpendable);
  if (!from) return [];
  const balances = accountBalances(accounts, transactions, today);
  const planned = transactions.filter((tx) => tx.status === 'planned' && tx.kind === 'transfer');
  return accounts
    .filter((a) => a.kind === 'card' && !a.archived)
    .flatMap((card) => {
      const payments = planned.filter((tx) => tx.toAccountId === card.id);
      if (!payments.every((tx) => isInstalment(tx) || tx.postponed)) return [];
      const owed = -(balances.get(card.id) ?? 0) - sumPrincipal(payments);
      if (owed <= 0) return [];
      const putOff = payments
        .filter((tx) => tx.postponed && !isInstalment(tx))
        .sort((a, b) => a.date.localeCompare(b.date))[0];
      return [
        {
          id: `card-due-${card.id}`,
          kind: 'transfer',
          amount: owed,
          accountId: from.id,
          toAccountId: card.id,
          date: putOff?.date ?? (card.dueDay ? nextDueDate(card.dueDay, today) : monthEnd(today)),
          status: 'planned',
          note: card.name,
          createdAt: card.updatedAt,
          updatedAt: card.updatedAt,
        } satisfies Transaction,
      ];
    });
}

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
  stored: readonly Transaction[],
  today: IsoDate,
  days: number,
): ProjectionPoint[] {
  const transactions = [...stored, ...cardPayments(accounts, stored, today)];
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
  stored: readonly Transaction[],
  categories: readonly Category[],
  today: IsoDate,
): SafeToSpend {
  const transactions = [...stored, ...cardPayments(accounts, stored, today)];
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
