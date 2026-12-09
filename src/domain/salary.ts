import type { DayKind, IsoDate, Minor, SalaryProfile, WorkDay } from './types';

/** Days that are paid without being worked: paid leave and public holidays. Sick leave is not cut. */
const PAID_OFF: ReadonlySet<DayKind> = new Set(['leave', 'holiday', 'sick']);

export interface WorkTotals {
  /** Days worked. */
  worked: number;
  /** Days of paid leave, sick leave or holiday. */
  paidOff: number;
  /** Days of unpaid leave. */
  unpaid: number;
  hours: number;
  overtime: number;
}

/** Totals of the work log between two dates, both included. */
export function workTotals(days: readonly WorkDay[], from: IsoDate, to: IsoDate): WorkTotals {
  const totals: WorkTotals = { worked: 0, paidOff: 0, unpaid: 0, hours: 0, overtime: 0 };
  for (const day of days) {
    if (day.date < from || day.date > to) continue;
    if (day.kind === 'work') totals.worked += 1;
    else if (day.kind === 'unpaid') totals.unpaid += 1;
    else if (PAID_OFF.has(day.kind)) totals.paidOff += 1;
    totals.hours += day.hours;
    totals.overtime += day.overtime;
  }
  return totals;
}

/**
 * One hour of normal work. A month counts as 30 days (Türkiye: 30 × 7.5 = 225 hours), a day as
 * `dailyHours` hours.
 */
export function hourlyRate(profile: SalaryProfile): number {
  const hours = profile.dailyHours > 0 ? profile.dailyHours : 1;
  if (profile.basis === 'monthly') return profile.rate / (30 * hours);
  if (profile.basis === 'daily') return profile.rate / hours;
  return profile.rate;
}

export interface Earnings {
  /** Pay for the normal work, after unpaid leave. */
  base: Minor;
  overtimePay: Minor;
  /** base + overtime: what the month has earned. */
  earned: Minor;
}

/** What the logged work earns; a monthly pay is cut by a 30th for every unpaid day. */
export function earnings(profile: SalaryProfile, totals: WorkTotals): Earnings {
  const hourly = hourlyRate(profile);
  let base: number;
  if (profile.basis === 'monthly') base = profile.rate - (profile.rate / 30) * totals.unpaid;
  else if (profile.basis === 'daily') base = profile.rate * (totals.worked + totals.paidOff);
  else base = profile.rate * totals.hours + hourly * profile.dailyHours * totals.paidOff;
  const overtimePay = hourly * profile.overtimeRate * totals.overtime;
  const rounded = { base: Math.round(Math.max(0, base)), overtimePay: Math.round(overtimePay) };
  return { ...rounded, earned: rounded.base + rounded.overtimePay };
}

/** The next pay day on or after `today`; a payday past the month's end falls on its last day. */
export function nextPayday(payday: number, today: IsoDate): IsoDate {
  const [y, m, d] = today.split('-').map(Number) as [number, number, number];
  const pick = (year: number, month: number) => {
    const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const day = Math.min(Math.max(1, payday), last);
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  };
  const thisMonth = pick(y, m);
  if (Number(thisMonth.slice(8)) >= d) return thisMonth;
  return m === 12 ? pick(y + 1, 1) : pick(y, m + 1);
}
