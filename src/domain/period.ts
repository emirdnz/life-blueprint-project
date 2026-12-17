import { addDaysIso, addMonthsIso, daysBetween, monthEnd, monthStart } from './dates';
import type { IsoDate } from './types';

export type PeriodPreset =
  | 'thisMonth'
  | 'lastMonth'
  | 'last30'
  | 'last60'
  | 'last90'
  | 'thisYear'
  | 'last1y'
  | 'last2y'
  | 'last3y';

export interface DateRange {
  from: IsoDate;
  to: IsoDate;
}

export function presetRange(preset: PeriodPreset, today: IsoDate): DateRange {
  if (preset === 'thisMonth') return { from: monthStart(today), to: monthEnd(today) };
  if (preset === 'lastMonth') {
    const from = addMonthsIso(monthStart(today), -1);
    return { from, to: monthEnd(from) };
  }
  if (preset === 'thisYear')
    return { from: `${today.slice(0, 4)}-01-01`, to: `${today.slice(0, 4)}-12-31` };
  if (preset === 'last30' || preset === 'last60' || preset === 'last90') {
    const days = Number(preset.slice(4));
    return { from: addDaysIso(today, 1 - days), to: today };
  }

  const years = Number(preset.slice(4, -1));
  const from = addDaysIso(addMonthsIso(today, -12 * years), 1);
  return { from, to: today };
}

/** The immediately preceding interval with the same inclusive number of calendar days. */
export function previousRange(from: IsoDate, to: IsoDate): DateRange {
  const toPrevious = addDaysIso(from, -1);
  const fromPrevious = addDaysIso(toPrevious, -daysBetween(from, to));
  return { from: fromPrevious, to: toPrevious };
}
