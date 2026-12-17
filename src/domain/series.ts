import { addDaysIso } from './dates';
import type { Id, IsoDate, Transaction } from './types';

export type RepeatMode = 'none' | 'weekly' | 'monthly' | 'yearly' | 'split';
export const SERIES_LIMIT = 120;

const pad = (n: number) => String(n).padStart(2, '0');

/** The same day `months` later; a 31st lands on the last day of shorter months. */
export function shiftMonths(iso: IsoDate, months: number): IsoDate {
  const [y = 0, m = 1, d = 1] = iso.split('-').map(Number);
  const total = y * 12 + (m - 1) + months;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${pad(month)}-${pad(Math.min(d, last))}`;
}

/**
 * Turns one entry into its whole series: a salary every month, rent twelve times, a phone bought in
 * six instalments. Every occurrence is an ordinary transaction, so balances, the forecast, the
 * calendar and the reports need no special case. Occurrences after today are planned.
 */
export function expandSeries(
  base: Transaction,
  mode: RepeatMode,
  count: number,
  today: IsoDate,
  makeId: () => Id,
): Transaction[] {
  const wanted = Math.min(Math.max(1, Math.floor(count)), SERIES_LIMIT);
  const n = mode === 'split' ? Math.min(wanted, base.amount) : wanted;
  if (mode === 'none' || n < 2) return [base];
  const seriesId = makeId();
  const part = Math.floor(base.amount / n);
  const first = base.amount - part * (n - 1);
  return Array.from({ length: n }, (_, i): Transaction => {
    const date =
      mode === 'weekly'
        ? addDaysIso(base.date, 7 * i)
        : shiftMonths(base.date, mode === 'yearly' ? 12 * i : i);
    return {
      ...base,
      id: i === 0 ? base.id : makeId(),
      amount: mode === 'split' ? (i === 0 ? first : part) : base.amount,
      date,
      status: date > today ? 'planned' : base.status,
      series: { id: seriesId, index: i + 1, count: n, mode: mode === 'split' ? 'split' : 'repeat' },
    };
  });
}

/**
 * Part of a plan happened — half the salary arrived, a bill was paid in part. The part becomes a done
 * entry dated today; the rest stays planned. When the part covers the whole plan, `rest` is undefined.
 */
export function splitPlanned(
  tx: Transaction,
  part: number,
  today: IsoDate,
  makeId: () => Id,
): { done: Transaction; rest?: Transaction } {
  const amount = Math.min(Math.max(1, Math.round(part)), tx.amount);
  if (amount >= tx.amount)
    return { done: { ...tx, status: 'done', date: tx.date > today ? today : tx.date } };
  // Interest for a postponement is paid first.
  const interest = tx.postponed && Math.min(tx.postponed.interest, amount);
  return {
    done: {
      ...tx,
      id: makeId(),
      amount,
      status: 'done',
      date: today,
      series: undefined,
      postponed: tx.postponed && { interest: interest! },
    },
    // The advances of a salary were counted with the part that came in.
    rest: {
      ...tx,
      amount: tx.amount - amount,
      advance: undefined,
      postponed: tx.postponed && { interest: tx.postponed.interest - interest! },
    },
  };
}

/** This occurrence and every later one in its series, in order. */
export function laterInSeries(all: readonly Transaction[], tx: Transaction): Transaction[] {
  const series = tx.series;
  if (!series) return [tx];
  return all
    .filter((t) => t.series?.id === series.id && t.series.index >= series.index)
    .sort((a, b) => (a.series?.index ?? 0) - (b.series?.index ?? 0));
}
