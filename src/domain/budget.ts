import { addDaysIso, addMonthsIso, daysBetween, monthEnd, monthStart } from './dates';
import type { Account, Budget, Id, IsoDate, Minor, Transaction } from './types';

/**
 * `over`: more went out than the limit · `short`: what is left does not cover what is still planned ·
 * `fast`: going quicker than usual · `ok`: none of these.
 */
export type EnvelopeStatus = 'ok' | 'fast' | 'short' | 'over';

/** The order in which envelopes need attention. */
const URGENCY: Record<EnvelopeStatus, number> = { over: 0, short: 1, fast: 2, ok: 3 };

/** Envelopes that need attention first; the rest keep their order. */
export const byUrgency = (envelopes: readonly Envelope[]): Envelope[] =>
  [...envelopes].sort((a, b) => URGENCY[a.status] - URGENCY[b.status]);

export interface Envelope {
  categoryId: Id;
  limit: Minor;
  spent: Minor;
  /** Still planned in this category for the rest of the month. */
  planned: Minor;
  /** limit − spent (below zero when over). */
  left: Minor;
  /**
   * Share of the limit usually gone by today: the category's own rhythm (rent goes on the 1st,
   * groceries spread out), never less than the share of the month gone by. The tick on the meter.
   */
  share: number;
  status: EnvelopeStatus;
}

export interface BudgetMonth {
  month: IsoDate;
  /** Share of the month behind us: 1 for a past month, 0 for a future one. */
  pace: number;
  /** Money in this month, done and still planned. */
  income: Minor;
  budgeted: Minor;
  /** Loan instalments and money for savings this month, done and still planned. */
  reserved: Minor;
  /** income − budgeted − reserved: money without a job yet; below zero the plan asks for more. */
  free: Minor;
  spent: Minor;
  envelopes: Envelope[];
  /** Spending in categories without an envelope, largest first. */
  unbudgeted: Array<{ categoryId: Id; spent: Minor }>;
}

/** Done spending per category between two days. */
function spendingByCategory(
  transactions: readonly Transaction[],
  from: IsoDate,
  to: IsoDate,
): Map<Id, Minor> {
  const byCategory = new Map<Id, Minor>();
  for (const tx of transactions) {
    if (tx.kind !== 'expense' || tx.status !== 'done' || tx.date < from || tx.date > to) continue;
    const id = tx.categoryId ?? 'other';
    byCategory.set(id, (byCategory.get(id) ?? 0) + tx.amount);
  }
  return byCategory;
}

/**
 * How much of each category's month is usually spent by `day`: the average over the three full
 * months before `monthFrom`, counting only months with spending in that category.
 */
function usualShares(
  transactions: readonly Transaction[],
  monthFrom: IsoDate,
  day: number,
): Map<Id, number> {
  const windows = [1, 2, 3].map((k) => {
    const start = addMonthsIso(monthFrom, -k);
    const end = monthEnd(start);
    const cut = addDaysIso(start, day - 1);
    return { start, end, cut: cut < end ? cut : end };
  });
  const first = windows[2]!.start;
  const last = windows[0]!.end;
  const sums = new Map<Id, Array<{ total: Minor; upTo: Minor }>>();
  for (const tx of transactions) {
    if (tx.kind !== 'expense' || tx.status !== 'done' || tx.date < first || tx.date > last)
      continue;
    const i = windows.findIndex((w) => tx.date >= w.start && tx.date <= w.end);
    if (i < 0) continue;
    const id = tx.categoryId ?? 'other';
    let months = sums.get(id);
    if (!months) {
      months = windows.map(() => ({ total: 0, upTo: 0 }));
      sums.set(id, months);
    }
    months[i]!.total += tx.amount;
    if (tx.date <= windows[i]!.cut) months[i]!.upTo += tx.amount;
  }
  const shares = new Map<Id, number>();
  for (const [id, months] of sums) {
    const seen = months.filter((m) => m.total > 0);
    if (seen.length) shares.set(id, seen.reduce((s, m) => s + m.upTo / m.total, 0) / seen.length);
  }
  return shares;
}

/** Running fast: more than the usual share by today allows, with a little slack. */
function statusOf(
  spent: Minor,
  planned: Minor,
  limit: Minor,
  share: number,
  pace: number,
): EnvelopeStatus {
  if (spent > limit) return 'over';
  if (planned > 0 && spent + planned > limit) return 'short';
  if (pace > 0 && pace < 1 && spent > limit * Math.min(1, share * 1.15 + 0.05)) return 'fast';
  return 'ok';
}

/** The envelopes of one month: what each allows, what went out of it, and whether it is running fast. */
export function budgetMonth(
  budgets: readonly Budget[],
  accounts: readonly Account[],
  transactions: readonly Transaction[],
  anchor: IsoDate,
  today: IsoDate,
): BudgetMonth {
  const from = monthStart(anchor);
  const to = monthEnd(anchor);
  const pace =
    today > to
      ? 1
      : today < from
        ? 0
        : (daysBetween(from, today) + 1) / (daysBetween(from, to) + 1);
  const spending = spendingByCategory(transactions, from, to);
  const current = pace > 0 && pace < 1;
  const usual = current
    ? usualShares(transactions, from, daysBetween(from, today) + 1)
    : new Map<Id, number>();
  const reservedInto = new Set(
    accounts.filter((a) => a.kind === 'loan' || a.kind === 'savings').map((a) => a.id),
  );

  let income = 0;
  let reserved = 0;
  const planned = new Map<Id, Minor>();
  for (const tx of transactions) {
    if (tx.date < from || tx.date > to) continue;
    // A plan that slipped into the past without happening is not counted on either side.
    if (tx.status === 'planned' && tx.date < today) continue;
    if (tx.kind === 'income') income += tx.amount;
    else if (
      tx.kind === 'transfer' &&
      tx.toAccountId &&
      reservedInto.has(tx.toAccountId) &&
      !reservedInto.has(tx.accountId)
    ) {
      reserved += tx.amount;
    } else if (tx.kind === 'expense' && tx.status === 'planned') {
      const id = tx.categoryId ?? 'other';
      planned.set(id, (planned.get(id) ?? 0) + tx.amount);
    }
  }

  const envelopes = budgets.map((b): Envelope => {
    const spent = spending.get(b.categoryId) ?? 0;
    const ahead = planned.get(b.categoryId) ?? 0;
    const share = current ? Math.max(pace, usual.get(b.categoryId) ?? 0) : pace;
    return {
      categoryId: b.categoryId,
      limit: b.amount,
      spent,
      planned: ahead,
      left: b.amount - spent,
      share,
      status: statusOf(spent, ahead, b.amount, share, pace),
    };
  });
  const budgeted = budgets.reduce((s, b) => s + b.amount, 0);
  const enveloped = new Set(budgets.map((b) => b.categoryId));
  return {
    month: from,
    pace,
    income,
    budgeted,
    reserved,
    free: income - budgeted - reserved,
    spent: envelopes.reduce((s, e) => s + e.spent, 0),
    envelopes,
    unbudgeted: [...spending.entries()]
      .filter(([id]) => !enveloped.has(id))
      .map(([categoryId, spent]) => ({ categoryId, spent }))
      .sort((a, b) => b.spent - a.spent),
  };
}

/** A round amount a little above `value`, at a step that grows with it: 5, 10, 50, then 100 units. */
export function roundUp(value: Minor): Minor {
  const step = value < 10_000 ? 500 : value < 100_000 ? 1_000 : value < 1_000_000 ? 5_000 : 10_000;
  return Math.ceil(value / step) * step;
}

/** The usual monthly spending of a category: the average of the three full months before `anchor`. */
export function suggestAmount(
  transactions: readonly Transaction[],
  categoryId: Id,
  anchor: IsoDate,
): Minor {
  const start = addMonthsIso(monthStart(anchor), -3);
  const end = monthEnd(addMonthsIso(monthStart(anchor), -1));
  const total = spendingByCategory(transactions, start, end).get(categoryId) ?? 0;
  return total > 0 ? roundUp(total / 3) : 0;
}

/** A first budget from the last three months: one envelope for each category with real spending. */
export function suggestBudgets(
  transactions: readonly Transaction[],
  anchor: IsoDate,
  limit = 9,
): Budget[] {
  const start = addMonthsIso(monthStart(anchor), -3);
  const end = monthEnd(addMonthsIso(monthStart(anchor), -1));
  return [...spendingByCategory(transactions, start, end).entries()]
    .filter(([id, total]) => id !== 'other' && total > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([categoryId, total]) => ({ categoryId, amount: roundUp(total / 3) }));
}

/** Moves part of one envelope's limit to another, never below zero. */
export function moveBetween(budgets: readonly Budget[], from: Id, to: Id, amount: Minor): Budget[] {
  const source = budgets.find((b) => b.categoryId === from);
  if (!source || from === to || amount <= 0) return [...budgets];
  const moved = Math.min(amount, source.amount);
  return budgets.map((b) =>
    b.categoryId === from
      ? { ...b, amount: b.amount - moved }
      : b.categoryId === to
        ? { ...b, amount: b.amount + moved }
        : b,
  );
}
