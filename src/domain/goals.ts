import { daysBetween } from './dates';
import { SERIES_LIMIT, shiftMonths } from './series';
import type { Account, Goal, IsoDate, Minor, Transaction } from './types';

/** Monthly dates from `first` up to and including `due`: at least one, at most the series limit. */
export function monthsUntil(first: IsoDate, due: IsoDate): number {
  let count = 0;
  while (count < SERIES_LIMIT && shiftMonths(first, count) <= due) count += 1;
  return Math.max(1, count);
}

/**
 * `total` as `count` monthly amounts that add up to it exactly: equal whole amounts (no cents), the
 * last one taking what is left. A total too small for whole amounts is split to the cent, and one too
 * small even for that stays a single amount.
 */
export function evenParts(total: Minor, count: number): Minor[] {
  const n = Math.max(1, Math.floor(count));
  if (n === 1) return [total];
  const whole = Math.ceil(total / n / 100) * 100;
  const cent = Math.ceil(total / n);
  const step = whole * (n - 1) < total ? whole : cent * (n - 1) < total ? cent : 0;
  if (!step) return [total];
  return [...Array.from({ length: n - 1 }, () => step), total - step * (n - 1)];
}

export interface GoalState {
  goal: Goal;
  saved: Minor;
  /** Contributions still planned (a monthly transfer set up toward the goal). */
  planned: Minor;
  left: Minor;
  progress: number;
  /** Whole months until the due day, at least one. */
  months: number | null;
  /** What is needed each month from now to reach it on time. */
  monthly: Minor | null;
  /** The planned contributions cover what is left. */
  onTrack: boolean;
}

/**
 * Where every goal stands. Money counts toward a goal when a transfer carries its id: into a savings
 * account it adds, out of one it takes back, and a transfer that does neither saves nothing. Deleting
 * the transfer takes it off again, so the goal never disagrees with the ledger.
 */
export function goalStates(
  goals: readonly Goal[],
  accounts: readonly Account[],
  transactions: readonly Transaction[],
  today: IsoDate,
): GoalState[] {
  const savings = new Set(accounts.filter((a) => a.kind === 'savings').map((a) => a.id));
  return goals.map((goal) => {
    let saved = 0;
    let planned = 0;
    for (const tx of transactions) {
      if (tx.goalId !== goal.id || tx.kind !== 'transfer') continue;
      const sign =
        (tx.toAccountId !== undefined && savings.has(tx.toAccountId) ? 1 : 0) -
        (savings.has(tx.accountId) ? 1 : 0);
      if (!sign) continue;
      if (tx.status === 'done') saved += sign * tx.amount;
      else if (tx.date >= today) planned += sign * tx.amount;
    }
    const left = Math.max(0, goal.target - saved);
    const months = goal.due ? Math.max(1, Math.ceil(daysBetween(today, goal.due) / 30.44)) : null;
    return {
      goal,
      saved,
      planned,
      left,
      progress: goal.target > 0 ? Math.min(1, Math.max(0, saved / goal.target)) : 0,
      months,
      // The regular part of an even monthly plan, the same amounts a goal's automatic plan uses.
      monthly: months && left > 0 ? (evenParts(left, months)[0] ?? null) : null,
      onTrack: left === 0 || planned >= left,
    };
  });
}
