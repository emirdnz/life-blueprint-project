import { startOfWeek } from 'date-fns';
import { addDaysIso, daysBetween, fromIso, toIso } from './dates';
import type { IsoDate, Note } from './types';

/** Tags a diary note can carry. Kept as keys, so a note reads the same in every language. */
export const NOTE_TAGS = ['work', 'health', 'family', 'money', 'study'] as const;
export type NoteTag = (typeof NOTE_TAGS)[number];

/** The most steps a plan holds; a backup with more does not load. */
export const MAX_STEPS = 50;

/** A plan shows on Today this many days before its day, and stays there once the day has passed. */
export const PLAN_SOON_DAYS = 14;

/** Open plans whose day is near or already past, the nearest first. */
export function plansDueSoon(
  notes: readonly Note[],
  today: IsoDate,
  days: number = PLAN_SOON_DAYS,
): Note[] {
  const until = addDaysIso(today, days);
  return notes
    .filter((n) => n.kind === 'plan' && !n.done && n.date <= until)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Days from today to the plan's day: 0 on the day, below zero once it has passed. */
export const daysLeft = (note: Note, today: IsoDate): number => daysBetween(today, note.date);

/** Steps done and steps in all; a plan without steps has none. */
export function stepProgress(note: Note): { done: number; total: number } {
  const steps = note.steps ?? [];
  return { done: steps.filter((s) => s.done).length, total: steps.length };
}

/** Monday of the week the day is in. */
export const weekStart = (date: IsoDate): IsoDate =>
  toIso(startOfWeek(fromIso(date), { weekStartsOn: 1 }));

export interface WeekDay {
  date: IsoDate;
  diary: Note[];
  plans: Note[];
}

/** The seven days from `start`, each with its diary notes and the plans due that day. */
export function weekOf(notes: readonly Note[], start: IsoDate): WeekDay[] {
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDaysIso(start, i);
    const onDay = notes.filter((n) => n.date === date);
    return {
      date,
      diary: onDay
        .filter((n) => n.kind === 'diary')
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
      plans: onDay.filter((n) => n.kind === 'plan'),
    };
  });
}
