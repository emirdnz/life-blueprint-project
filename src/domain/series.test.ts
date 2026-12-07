import { describe, expect, it } from 'vitest';
import { expandSeries, laterInSeries, shiftMonths, splitPlanned } from './series';
import type { Transaction } from './types';

const base: Transaction = {
  id: 't1',
  kind: 'expense',
  amount: 1000000,
  accountId: 'card',
  categoryId: 'cat-shopping',
  date: '2026-10-31',
  status: 'done',
  note: 'Telefon',
  createdAt: '2026-10-31T10:00:00.000Z',
  updatedAt: '2026-10-31T10:00:00.000Z',
};
let n = 0;
const makeId = () => `id${(n += 1)}`;

describe('series', () => {
  it('keeps the day of month and lands a 31st on shorter months', () => {
    expect(shiftMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(shiftMonths('2026-10-31', 2)).toBe('2026-12-31');
    expect(shiftMonths('2026-11-15', 3)).toBe('2027-02-15');
    expect(shiftMonths('2028-01-29', 1)).toBe('2028-02-29');
  });

  it('splits a purchase into instalments that add up to the price, later ones planned', () => {
    const parts = expandSeries({ ...base, amount: 1000001 }, 'split', 3, '2026-12-05', makeId);
    expect(parts.map((p) => p.amount)).toEqual([333335, 333333, 333333]);
    expect(parts.reduce((s, p) => s + p.amount, 0)).toBe(1000001);
    expect(parts.map((p) => p.date)).toEqual(['2026-10-31', '2026-11-30', '2026-12-31']);
    expect(parts.map((p) => p.status)).toEqual(['done', 'done', 'planned']);
    expect(parts[0]?.id).toBe('t1');
    expect(new Set(parts.map((p) => p.series?.id)).size).toBe(1);
    expect(parts[2]?.series).toMatchObject({ index: 3, count: 3, mode: 'split' });
  });

  it('repeats a salary from January: the past ones done, the rest planned', () => {
    const salary: Transaction = {
      ...base,
      kind: 'income',
      amount: 30000000,
      date: '2026-01-01',
      categoryId: 'cat-salary',
    };
    const all = expandSeries(salary, 'monthly', 13, '2026-12-05', makeId);
    expect(all).toHaveLength(13);
    expect(all.filter((t) => t.status === 'done')).toHaveLength(12);
    expect(all.at(-1)).toMatchObject({ date: '2027-01-01', status: 'planned', amount: 30000000 });
    expect(laterInSeries(all, all[10]!).map((t) => t.date)).toEqual([
      '2026-11-01',
      '2026-12-01',
      '2027-01-01',
    ]);
  });

  it('weekly and yearly steps; one occurrence stays a plain entry', () => {
    expect(expandSeries(base, 'weekly', 3, '2026-12-05', makeId).map((t) => t.date)).toEqual([
      '2026-10-31',
      '2026-11-07',
      '2026-11-14',
    ]);
    expect(expandSeries(base, 'yearly', 2, '2026-12-05', makeId).map((t) => t.date)).toEqual([
      '2026-10-31',
      '2027-10-31',
    ]);
    expect(expandSeries(base, 'monthly', 1, '2026-12-05', makeId)).toEqual([base]);
    expect(expandSeries(base, 'none', 12, '2026-12-05', makeId)).toEqual([base]);
  });
});

describe('part of a plan', () => {
  const plan: Transaction = {
    ...base,
    id: 'p1',
    kind: 'income',
    categoryId: 'cat-salary',
    amount: 3000000,
    date: '2026-12-15',
    status: 'planned',
    series: { id: 's1', index: 3, count: 12, mode: 'repeat' },
  };

  it('records the part as done today and keeps the rest planned', () => {
    const { done, rest } = splitPlanned(plan, 1000000, '2026-12-06', makeId);
    expect(done).toMatchObject({ amount: 1000000, status: 'done', date: '2026-12-06' });
    expect(done.series).toBeUndefined();
    expect(done.id).not.toBe('p1');
    expect(rest).toMatchObject({
      id: 'p1',
      amount: 2000000,
      status: 'planned',
      date: '2026-12-15',
    });
    expect(rest?.series).toEqual(plan.series);
  });

  it('marks the whole plan done when the part covers it', () => {
    const { done, rest } = splitPlanned(plan, 5000000, '2026-12-06', makeId);
    expect(rest).toBeUndefined();
    expect(done).toMatchObject({ id: 'p1', amount: 3000000, status: 'done', date: '2026-12-06' });
  });
});
