import { describe, expect, it } from 'vitest';
import { earnings, hourlyRate, nextPayday, workTotals } from './salary';
import type { SalaryProfile, WorkDay } from './types';

const at = '2026-12-09T00:00:00.000Z';
const day = (date: string, kind: WorkDay['kind'], hours = 0, overtime = 0): WorkDay => ({
  date,
  kind,
  hours,
  overtime,
  updatedAt: at,
});
const monthly: SalaryProfile = {
  basis: 'monthly',
  rate: 5_500_000, // 55.000,00 TL in kuruş
  payday: 15,
  dailyHours: 7.5,
  overtimeRate: 1.5,
  updatedAt: at,
};

describe('workTotals', () => {
  it('counts only the days inside the range, by kind', () => {
    const days = [
      day('2026-11-30', 'work', 8),
      day('2026-12-01', 'work', 7.5, 2),
      day('2026-12-02', 'leave'),
      day('2026-12-03', 'unpaid'),
      day('2026-12-04', 'sick'),
      day('2026-12-05', 'work', 7.5, 1.5),
    ];
    expect(workTotals(days, '2026-12-01', '2026-12-31')).toEqual({
      worked: 2,
      paidOff: 2,
      unpaid: 1,
      hours: 15,
      overtime: 3.5,
    });
  });
});

describe('earnings', () => {
  it('pays a monthly salary in full and adds overtime at 1.5 times the hour (225 hours a month)', () => {
    expect(hourlyRate(monthly)).toBeCloseTo(5_500_000 / 225);
    const result = earnings(monthly, {
      worked: 22,
      paidOff: 0,
      unpaid: 0,
      hours: 165,
      overtime: 10,
    });
    expect(result.base).toBe(5_500_000);
    expect(result.overtimePay).toBe(Math.round((5_500_000 / 225) * 1.5 * 10));
    expect(result.earned).toBe(result.base + result.overtimePay);
  });

  it('cuts a 30th of the monthly pay for every unpaid day', () => {
    const result = earnings(monthly, {
      worked: 20,
      paidOff: 0,
      unpaid: 3,
      hours: 150,
      overtime: 0,
    });
    expect(result.base).toBe(5_500_000 - Math.round((5_500_000 / 30) * 3));
  });

  it('pays a daily rate for worked and paid days off', () => {
    const daily: SalaryProfile = { ...monthly, basis: 'daily', rate: 200_000, dailyHours: 8 };
    const result = earnings(daily, { worked: 5, paidOff: 1, unpaid: 1, hours: 40, overtime: 2 });
    expect(result.base).toBe(200_000 * 6);
    expect(result.overtimePay).toBe(Math.round((200_000 / 8) * 1.5 * 2));
  });

  it('pays an hourly rate for the hours and for paid days off', () => {
    const hourly: SalaryProfile = { ...monthly, basis: 'hourly', rate: 2_000, dailyHours: 8 };
    const result = earnings(hourly, { worked: 3, paidOff: 1, unpaid: 0, hours: 24, overtime: 4 });
    expect(result.base).toBe(2_000 * 24 + 2_000 * 8);
    expect(result.overtimePay).toBe(2_000 * 1.5 * 4);
  });
});

describe('nextPayday', () => {
  it('stays in this month until the day has passed', () => {
    expect(nextPayday(15, '2026-12-09')).toBe('2026-12-15');
    expect(nextPayday(15, '2026-12-15')).toBe('2026-12-15');
    expect(nextPayday(15, '2026-12-16')).toBe('2027-01-15');
  });

  it('moves a day past the month end to its last day', () => {
    expect(nextPayday(31, '2027-02-10')).toBe('2027-02-28');
  });
});
