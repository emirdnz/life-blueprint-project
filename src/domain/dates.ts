import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  endOfMonth,
  format,
  parseISO,
  startOfMonth,
} from 'date-fns';
import type { IsoDate } from './types';

export const toIso = (date: Date): IsoDate => format(date, 'yyyy-MM-dd');
export const fromIso = (iso: IsoDate): Date => parseISO(iso);
export const todayIso = (): IsoDate => toIso(new Date());

export const addDaysIso = (iso: IsoDate, days: number): IsoDate =>
  toIso(addDays(fromIso(iso), days));
export const addMonthsIso = (iso: IsoDate, months: number): IsoDate =>
  toIso(addMonths(fromIso(iso), months));
export const daysBetween = (from: IsoDate, to: IsoDate): number =>
  differenceInCalendarDays(fromIso(to), fromIso(from));

export const monthStart = (iso: IsoDate): IsoDate => toIso(startOfMonth(fromIso(iso)));
export const monthEnd = (iso: IsoDate): IsoDate => toIso(endOfMonth(fromIso(iso)));
/** `2026-12` */
export const monthKey = (iso: IsoDate): string => iso.slice(0, 7);

/** A real calendar day. `2026-12-45` has the right shape but is not one, and formatting it would throw. */
export const isValidIso = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = fromIso(value);
  return !Number.isNaN(date.getTime()) && toIso(date) === value;
};
