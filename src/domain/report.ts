import { isDebtPayment } from './balances';
import { addDaysIso, addMonthsIso, daysBetween, monthEnd, monthStart } from './dates';
import type { Account, Id, IsoDate, Minor, Transaction } from './types';

export type Span = 'month' | 'year';

export interface Flow {
  income: Minor;
  expense: Minor;
  /** Loan instalments. */
  debt: Minor;
  /** Net money moved into savings. */
  saved: Minor;
}

export interface Bucket {
  start: IsoDate;
  income: Minor;
  /** expense + debt */
  out: Minor;
  plannedIn: Minor;
  plannedOut: Minor;
}

export interface CategoryShare {
  /** A category id, or `debt` for loan instalments. */
  id: Id;
  amount: Minor;
  previous: Minor;
  count: number;
}

export interface Report {
  span: Span;
  from: IsoDate;
  to: IsoDate;
  /** The period reaches today: totals so far, comparisons against the same stretch before. */
  current: boolean;
  flow: Flow;
  /** The same stretch of the previous period, when the ledger reaches back that far. */
  previous?: Flow;
  out: Minor;
  kept: Minor;
  /** kept / income, when there was income. */
  rate: number | null;
  categories: CategoryShare[];
  buckets: Bucket[];
  /** Planned for the rest of the period. */
  plannedIn: Minor;
  plannedOut: Minor;
  biggest?: Transaction;
  peak?: { start: IsoDate; out: Minor };
  /** Spending per elapsed day. */
  daily: Minor;
  count: number;
}

export function periodBounds(span: Span, anchor: IsoDate): { from: IsoDate; to: IsoDate } {
  if (span === 'month') return { from: monthStart(anchor), to: monthEnd(anchor) };
  const year = anchor.slice(0, 4);
  return { from: `${year}-01-01`, to: `${year}-12-31` };
}

export const shiftPeriod = (span: Span, anchor: IsoDate, step: number): IsoDate =>
  addMonthsIso(periodBounds(span, anchor).from, span === 'month' ? step : 12 * step);

const emptyFlow = (): Flow => ({ income: 0, expense: 0, debt: 0, saved: 0 });

function classify(accounts: readonly Account[]) {
  const loans = new Set(accounts.filter((a) => a.kind === 'loan').map((a) => a.id));
  const savings = new Set(accounts.filter((a) => a.kind === 'savings').map((a) => a.id));
  return (tx: Transaction, flow: Flow) => {
    if (tx.kind === 'income') flow.income += tx.amount;
    else if (tx.kind === 'expense') flow.expense += tx.amount;
    else if (isDebtPayment(tx, loans)) flow.debt += tx.amount;
    else if (
      tx.toAccountId !== undefined &&
      savings.has(tx.toAccountId) &&
      !savings.has(tx.accountId)
    )
      flow.saved += tx.amount;
    else if (
      savings.has(tx.accountId) &&
      tx.toAccountId !== undefined &&
      !savings.has(tx.toAccountId)
    )
      flow.saved -= tx.amount;
  };
}

/**
 * "How did this month / this year go?" — what came in, what went out and where, what was kept,
 * against the same stretch of the period before. Only what happened counts; plans are listed apart.
 */
export function buildReport(
  accounts: readonly Account[],
  transactions: readonly Transaction[],
  span: Span,
  anchor: IsoDate,
  today: IsoDate,
): Report {
  const { from, to } = periodBounds(span, anchor);
  const current = from <= today && today <= to;
  const until = current ? today : to;
  const add = classify(accounts);
  const loans = new Set(accounts.filter((a) => a.kind === 'loan').map((a) => a.id));

  const prevFrom = shiftPeriod(span, from, -1);
  const prevUntil = current ? addDaysIso(prevFrom, daysBetween(from, until)) : addDaysIso(from, -1);
  const earliest = transactions.reduce<IsoDate | undefined>(
    (m, tx) => (m === undefined || tx.date < m ? tx.date : m),
    undefined,
  );
  const reachesBack = earliest !== undefined && earliest <= prevFrom;

  const flow = emptyFlow();
  const previous = emptyFlow();
  const byCategory = new Map<Id, CategoryShare>();
  const share = (id: Id) => {
    let entry = byCategory.get(id);
    if (!entry) {
      entry = { id, amount: 0, previous: 0, count: 0 };
      byCategory.set(id, entry);
    }
    return entry;
  };

  const bucketStarts: IsoDate[] = [];
  if (span === 'month') for (let d = from; d <= to; d = addDaysIso(d, 1)) bucketStarts.push(d);
  else for (let m = 0; m < 12; m += 1) bucketStarts.push(addMonthsIso(from, m));
  const buckets: Bucket[] = bucketStarts.map((start) => ({
    start,
    income: 0,
    out: 0,
    plannedIn: 0,
    plannedOut: 0,
  }));
  const bucketOf = (date: IsoDate) =>
    buckets[span === 'month' ? daysBetween(from, date) : Number(date.slice(5, 7)) - 1];

  let plannedIn = 0;
  let plannedOut = 0;
  let biggest: Transaction | undefined;
  let count = 0;

  for (const tx of transactions) {
    const debt = isDebtPayment(tx, loans);
    const outflow = tx.kind === 'expense' || debt;
    if (tx.status === 'done' && reachesBack && tx.date >= prevFrom && tx.date <= prevUntil) {
      add(tx, previous);
      if (outflow) share(debt ? 'debt' : (tx.categoryId ?? 'other')).previous += tx.amount;
    }
    if (tx.date < from || tx.date > to) continue;
    const bucket = bucketOf(tx.date);
    if (tx.status === 'planned') {
      if (tx.date < today) continue;
      if (tx.kind === 'income') {
        plannedIn += tx.amount;
        if (bucket) bucket.plannedIn += tx.amount;
      } else if (outflow) {
        plannedOut += tx.amount;
        if (bucket) bucket.plannedOut += tx.amount;
      }
      continue;
    }
    count += 1;
    add(tx, flow);
    if (tx.kind === 'income' && bucket) bucket.income += tx.amount;
    if (outflow) {
      if (bucket) bucket.out += tx.amount;
      const entry = share(debt ? 'debt' : (tx.categoryId ?? 'other'));
      entry.amount += tx.amount;
      entry.count += 1;
      if (tx.kind === 'expense' && (!biggest || tx.amount > biggest.amount)) biggest = tx;
    }
  }

  const out = flow.expense + flow.debt;
  const kept = flow.income - out;
  const elapsed = Math.max(1, daysBetween(from, until) + 1);
  const peakBucket = buckets.reduce<Bucket | undefined>(
    (m, b) => (b.out > (m?.out ?? 0) ? b : m),
    undefined,
  );
  return {
    span,
    from,
    to,
    current,
    flow,
    previous: reachesBack ? previous : undefined,
    out,
    kept,
    rate: flow.income > 0 ? kept / flow.income : null,
    categories: [...byCategory.values()]
      .filter((c) => c.amount > 0)
      .sort((a, b) => b.amount - a.amount),
    buckets,
    plannedIn,
    plannedOut,
    biggest,
    peak: peakBucket ? { start: peakBucket.start, out: peakBucket.out } : undefined,
    daily: Math.round(flow.expense / elapsed),
    count,
  };
}

/** Relative change, or null when there is nothing to compare with. */
export const change = (now: Minor, before: Minor | undefined): number | null =>
  before === undefined || before === 0 ? null : (now - before) / before;
