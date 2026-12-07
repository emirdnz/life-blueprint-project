import type { QuickEntry } from './quickEntry';
import type { Category, Id, IsoDate, Minor } from './types';

/** What was chosen by hand under the one-line entry, on top of what the text says. */
export interface QuickPicks {
  kind?: 'income' | 'expense';
  /** `null`: the amount was cleared by hand, so the one in the text does not count either. */
  amount?: Minor | null;
  categoryId?: Id;
  accountId?: Id;
  date?: IsoDate;
  /** Picks that later typing replaced. They return once the text no longer says that part. */
  replaced?: Omit<QuickPicks, 'replaced'>;
}

/** The entry that will be saved: the text, with the picked parts in place of the written ones. */
export function applyPicks(
  entry: QuickEntry,
  picks: QuickPicks,
  today: IsoDate,
  categoryById: ReadonlyMap<Id, Category>,
): QuickEntry {
  const kindOf = (id: Id | undefined) => categoryById.get(id ?? '')?.kind;
  const kind = picks.kind ?? kindOf(picks.categoryId) ?? entry.kind;
  const categoryId = [picks.categoryId, entry.categoryId].find((id) => id && kindOf(id) === kind);
  const date = picks.date ?? entry.date;
  // "planla" in the text keeps it a plan whatever the day; a written future day does not.
  const saidPlanned = entry.status === 'planned' && entry.date <= today;
  return {
    ...entry,
    kind,
    categoryId,
    amount: picks.amount === undefined ? entry.amount : picks.amount,
    accountId: picks.accountId ?? entry.accountId,
    date,
    dateGiven: picks.date || entry.dateGiven ? true : undefined,
    status: date > today || saidPlanned ? 'planned' : 'done',
  };
}

type Part = keyof Omit<QuickPicks, 'replaced'>;

/**
 * The last word wins: typing a new amount, place, account or day replaces the earlier pick. This runs
 * on every key, and half a word can read as something else ("15" on the way to "15 aralık", "mon" to
 * "mont"), so a replaced pick is only set aside.
 */
export function keepPicks(before: QuickEntry, after: QuickEntry, picks: QuickPicks): QuickPicks {
  const { replaced, ...next } = picks;
  const aside: NonNullable<QuickPicks['replaced']> = { ...replaced };
  const move = (from: QuickPicks, to: QuickPicks, parts: readonly Part[]) => {
    for (const part of parts) {
      if (part in from) Object.assign(to, { [part]: from[part] });
      delete from[part];
    }
  };
  const settle = (said: boolean, changed: boolean, ...parts: Part[]) => {
    const picked = parts.some((part) => part in next);
    if (said && changed && picked) {
      for (const part of parts) delete aside[part];
      move(next, aside, parts);
    } else if (!said) {
      // A newer pick stays; the one set aside before it is forgotten.
      move(aside, picked ? {} : next, parts);
    }
  };
  settle(after.amount !== null, after.amount !== before.amount, 'amount');
  settle(Boolean(after.accountId), after.accountId !== before.accountId, 'accountId');
  // Without a day the text already means today, so "bugün" changes only `dateGiven`.
  settle(Boolean(after.dateGiven), !before.dateGiven || after.date !== before.date, 'date');
  settle(Boolean(after.categoryId), after.categoryId !== before.categoryId, 'categoryId', 'kind');
  return Object.keys(aside).length ? { ...next, replaced: aside } : next;
}
