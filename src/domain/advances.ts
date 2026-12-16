import { addMonthsIso, daysBetween } from './dates';
import { effectiveDate } from './forecast';
import type { Category, Id, IsoDate, Minor, TakenAdvance, Transaction } from './types';

const WORDS = /avans|advance/i;
/** Cash drawn from a credit card is a debt, not pay. */
const FROM_CARD = /nakit\s+avans|cash\s+advance/i;
/** A salary that came in longer ago than this is not the one before the planned one. */
const PAY_PERIOD_DAYS = 45;

/** Pay taken before payday: in its own category, or written as one ("avans") under a general one. */
export function isAdvance(tx: Transaction, category: Category | undefined): boolean {
  if (tx.kind !== 'income') return false;
  if (category?.key === 'advance' || WORDS.test(category?.name ?? '')) return true;
  const general = !category || category.key === 'salary' || category.key === 'other-income';
  return general && WORDS.test(tx.note) && !FROM_CARD.test(tx.note);
}

export const isSalary = (tx: Transaction, category: Category | undefined): boolean =>
  tx.kind === 'income' && category?.key === 'salary' && !isAdvance(tx, category);

/**
 * The transactions with every planned salary reduced by the advances already received: what is still
 * to come. A planned salary is written down whole (see `toStored`), so adding, changing or deleting
 * an advance is all it takes — the rest follows from here.
 *
 * An advance belongs to the first salary still to come after it. One taken before the last salary
 * that came in was settled then; without such a salary, the month before payday counts. What does
 * not fit one salary is taken off the next.
 */
export function settleAdvances(
  transactions: readonly Transaction[],
  categories: readonly Category[],
  today: IsoDate,
): Transaction[] {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const categoryOf = (tx: Transaction) => byId.get(tx.categoryId ?? '');
  const salaries = transactions
    .filter((tx) => tx.status === 'planned' && isSalary(tx, categoryOf(tx)))
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  const [first] = salaries;
  if (!first) return [...transactions];

  const settledUntil = (tx: Transaction) =>
    tx.advance && tx.advance.until > tx.date ? tx.advance.until : tx.date;
  const last = transactions
    .filter((tx) => tx.status === 'done' && isSalary(tx, categoryOf(tx)))
    .sort((a, b) => settledUntil(a).localeCompare(settledUntil(b)))
    .at(-1);
  const recent =
    last && daysBetween(settledUntil(last), first.date) <= PAY_PERIOD_DAYS ? last : undefined;
  const from = recent ? settledUntil(recent) : addMonthsIso(first.date, -1);
  const advances = transactions
    .filter((tx) => tx.status === 'done' && tx.date > from && isAdvance(tx, categoryOf(tx)))
    .sort((a, b) => a.date.localeCompare(b.date));

  const taken = new Map<Id, TakenAdvance>();
  let open: Minor = recent?.advance?.over ?? 0;
  let until = from;
  let next = 0;
  for (const salary of salaries) {
    const payday = effectiveDate(salary, today);
    for (let a = advances[next]; a && a.date <= payday; a = advances[next]) {
      open += a.amount;
      until = a.date;
      next += 1;
    }
    if (open <= 0) continue;
    const amount = Math.min(open, salary.amount);
    open -= amount;
    taken.set(salary.id, { amount, until, ...(open > 0 && { over: open }) });
  }
  return transactions.map((tx) => {
    const advance = taken.get(tx.id);
    return advance ? { ...tx, amount: tx.amount - advance.amount, advance } : tx;
  });
}

/** The whole of a salary, before its advances. */
export const wholeAmount = (tx: Transaction): Minor => tx.amount + (tx.advance?.amount ?? 0);

/**
 * How a transaction is written down. A planned salary keeps its whole amount, because the advances
 * taken off it can still change; one that came in keeps what came in and what had been taken off.
 */
export function toStored(tx: Transaction): Transaction {
  if (!tx.advance || tx.status === 'done') return tx;
  return { ...tx, amount: wholeAmount(tx), advance: undefined };
}
