import type { DebtSide } from './debtPlan';
import { cardPayments } from './forecast';
import { shiftMonths } from './series';
import type { Account, Id, IsoDate, Minor, Transaction } from './types';

/** The part of a payment that is interest for having put it off. It pays off no debt. */
export const interestOf = (tx: Transaction): Minor => tx.postponed?.interest ?? 0;

/** Only a payment that is still to be made can be put off. */
export const canPostpone = (tx: Transaction): boolean =>
  tx.status === 'planned' && tx.kind !== 'income';

/** Money moved between one's own cash, bank and savings cannot cost interest. */
export function takesInterest(tx: Transaction, accounts: readonly Account[]): boolean {
  if (tx.kind === 'expense') return true;
  const to = accounts.find((a) => a.id === tx.toAccountId);
  return to?.kind === 'card' || to?.kind === 'loan' || to?.kind === 'person';
}

/** The same payment on a later day; the interest is paid with it, on top of any from before. */
export function postpone(tx: Transaction, date: IsoDate, interest: Minor): Transaction {
  return {
    ...tx,
    date,
    status: 'planned',
    amount: tx.amount + interest,
    postponed: { interest: interestOf(tx) + interest },
  };
}

/** The same day of the month, in the first month where that day is still ahead. */
export function nextMonthFor(date: IsoDate, today: IsoDate): IsoDate {
  let months = 1;
  while (shiftMonths(date, months) <= today) months += 1;
  return shiftMonths(date, months);
}

/**
 * The next payment of a debt: the first one planned, or for a card the one the forecast expects on
 * its due day (that one is not in the ledger yet), whichever comes first. `them`: the next payment
 * from a person who owes you.
 */
export function nextPayment(
  accountId: Id,
  accounts: readonly Account[],
  transactions: readonly Transaction[],
  today: IsoDate,
  side: DebtSide = 'me',
): { tx: Transaction; stored: boolean } | undefined {
  const planned = transactions
    .filter(
      (tx) =>
        tx.status === 'planned' &&
        tx.kind === 'transfer' &&
        (side === 'me' ? tx.toAccountId : tx.accountId) === accountId,
    )
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const expected =
    side === 'me'
      ? cardPayments(accounts, transactions, today).find((tx) => tx.toAccountId === accountId)
      : undefined;
  if (expected && (!planned || expected.date < planned.date))
    return { tx: expected, stored: false };
  return planned && { tx: planned, stored: true };
}
