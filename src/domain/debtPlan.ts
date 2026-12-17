import { expandSeries } from './series';
import type { Account, Id, IsoDate, Minor, Transaction } from './types';

/** Who pays: `me` pays a debt off, `them` pay back what they owe. */
export type DebtSide = 'me' | 'them';

/** What a payment takes off the debt: its amount without the interest for having put it off. */
export const principalOf = (tx: Transaction): Minor => tx.amount - (tx.postponed?.interest ?? 0);

export const sumPrincipal = (list: readonly Transaction[]): Minor =>
  list.reduce((sum, tx) => sum + principalOf(tx), 0);

/** A payment planned as one part of a debt, not a one-off the person planned on their own. */
export const isInstalment = (tx: Transaction): boolean =>
  tx.kind === 'transfer' && tx.series?.mode === 'split';

/**
 * The instalments still to come for a debt, in order. A card or a person also has payments that are
 * no instalment, so only the parts of a plan count there; a loan is paid in instalments only.
 */
export function planOf(account: Account, transactions: readonly Transaction[]): Transaction[] {
  return transactions
    .filter(
      (tx) =>
        tx.status === 'planned' &&
        tx.kind === 'transfer' &&
        (tx.toAccountId === account.id ||
          (account.kind === 'person' && tx.accountId === account.id)) &&
        (account.kind === 'loan' || isInstalment(tx)),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * A debt split into monthly parts that add up to exactly `first.amount`. A single part left is still
 * part of a plan, so it keeps its place in a series.
 */
export function splitDebt(
  first: Transaction,
  count: number,
  today: IsoDate,
  makeId: () => Id,
): Transaction[] {
  const list = expandSeries(first, 'split', count, today, makeId);
  const [only] = list;
  return only && !only.series
    ? [{ ...only, series: { id: makeId(), index: 1, count: 1, mode: 'split' } }]
    : list;
}
