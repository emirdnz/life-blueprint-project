import { describe, expect, it } from 'vitest';
import { accountBalances } from './balances';
import { buildReport, change } from './report';
import type { Account, Transaction } from './types';

const stamp = '2026-01-01T00:00:00.000Z';
const account = (id: string, kind: Account['kind']): Account => ({
  id,
  name: id,
  kind,
  openingBalance: 0,
  order: 0,
  archived: false,
  createdAt: stamp,
  updatedAt: stamp,
});
const accounts = [
  account('bank', 'bank'),
  account('card', 'card'),
  account('save', 'savings'),
  account('loan', 'loan'),
];
let n = 0;
const tx = (p: Partial<Transaction>): Transaction => ({
  id: `t${(n += 1)}`,
  kind: 'expense',
  amount: 0,
  accountId: 'bank',
  date: '2026-12-01',
  status: 'done',
  note: '',
  createdAt: stamp,
  updatedAt: stamp,
  ...p,
});

const ledger: Transaction[] = [
  tx({ kind: 'income', amount: 30000000, date: '2026-11-01', categoryId: 'cat-salary' }),
  tx({ amount: 400000, date: '2026-11-03', categoryId: 'cat-groceries', accountId: 'card' }),
  tx({ kind: 'income', amount: 30000000, date: '2026-12-01', categoryId: 'cat-salary' }),
  tx({ amount: 250000, date: '2026-12-02', categoryId: 'cat-groceries', accountId: 'card' }),
  tx({ amount: 4500000, date: '2026-12-03', categoryId: 'cat-rent' }),
  tx({ kind: 'transfer', amount: 3850000, date: '2026-12-04', toAccountId: 'loan' }),
  tx({ kind: 'transfer', amount: 2000000, date: '2026-12-04', toAccountId: 'save' }),
  tx({ kind: 'transfer', amount: 250000, date: '2026-12-04', toAccountId: 'card' }),
  tx({ amount: 99999, date: '2026-12-20', categoryId: 'cat-subscriptions', status: 'planned' }),
  tx({
    kind: 'transfer',
    amount: 3850000,
    date: '2027-01-04',
    toAccountId: 'loan',
    status: 'planned',
  }),
];

describe('buildReport', () => {
  it('counts loan instalments as money out, savings apart, and ignores card payments', () => {
    const r = buildReport(accounts, ledger, 'month', '2026-12-10', '2026-12-05');
    expect(r.flow).toEqual({ income: 30000000, expense: 4750000, debt: 3850000, saved: 2000000 });
    expect(r.out).toBe(8600000);
    expect(r.kept).toBe(21400000);
    expect(r.rate).toBeCloseTo(0.7133, 3);
    expect(r.categories.map((c) => c.id)).toEqual(['cat-rent', 'debt', 'cat-groceries']);
    expect(r.plannedOut).toBe(99999);
    expect(r.biggest?.categoryId).toBe('cat-rent');
    expect(r.buckets).toHaveLength(31);
    expect(r.buckets[3]?.out).toBe(3850000);
    expect(r.daily).toBe(Math.round(4750000 / 5));
  });

  it('compares the month so far with the same days of last month', () => {
    const r = buildReport(accounts, ledger, 'month', '2026-12-10', '2026-12-05');
    expect(r.previous).toEqual({ income: 30000000, expense: 400000, debt: 0, saved: 0 });
    expect(r.categories.find((c) => c.id === 'cat-groceries')?.previous).toBe(400000);
    expect(change(r.flow.income, r.previous?.income)).toBe(0);
  });

  it('a year has twelve months and skips comparison when the ledger is younger', () => {
    const r = buildReport(accounts, ledger, 'year', '2026-12-05', '2026-12-05');
    expect(r.buckets).toHaveLength(12);
    expect(r.buckets[10]?.income).toBe(30000000);
    expect(r.flow.income).toBe(60000000);
    expect(r.previous).toBeUndefined();
    expect(change(5, undefined)).toBeNull();
  });
  it('a year filled in on the first day is history: reports count it, the balance does not', () => {
    const fresh = {
      ...account('pay', 'bank'),
      openingBalance: 8500000,
      createdAt: '2026-12-05T08:00:00.000Z',
    };
    const salaries = Array.from({ length: 12 }, (_, i) =>
      tx({
        kind: 'income',
        amount: 30000000,
        accountId: 'pay',
        categoryId: 'cat-salary',
        date: `2026-${String(i + 1).padStart(2, '0')}-01`,
      }),
    );
    const today = tx({ amount: 50000, accountId: 'pay', date: '2026-12-05' });
    expect(accountBalances([fresh], [...salaries, today], '2026-12-05').get('pay')).toBe(8450000);
    expect(buildReport([fresh], salaries, 'year', '2026-12-05', '2026-12-05').flow.income).toBe(
      360000000,
    );
  });

  it('uses daily buckets and the same length previous range for a short custom period', () => {
    const entries = [
      tx({ kind: 'income', amount: 1000, date: '2026-11-21' }),
      tx({ amount: 200, date: '2026-12-03', categoryId: 'cat-groceries' }),
    ];
    const r = buildReport(accounts, entries, 'month', '2026-12-05', '2026-12-05', {
      from: '2026-12-01',
      to: '2026-12-10',
    });

    expect(r.span).toBe('month');
    expect(r.buckets).toHaveLength(10);
    expect(r.previous).toEqual({ income: 1000, expense: 0, debt: 0, saved: 0 });
    expect(r.buckets[2]?.out).toBe(200);
  });

  it('uses monthly buckets across custom ranges longer than 62 days', () => {
    const entries = [
      tx({ kind: 'income', amount: 1000, date: '2026-10-15' }),
      tx({ amount: 200, date: '2027-01-14', categoryId: 'cat-groceries' }),
    ];
    const r = buildReport(accounts, entries, 'month', '2026-10-15', '2027-01-05', {
      from: '2026-10-15',
      to: '2027-01-14',
    });

    expect(r.span).toBe('year');
    expect(r.buckets.map((bucket) => bucket.start)).toEqual([
      '2026-10-01',
      '2026-11-01',
      '2026-12-01',
      '2027-01-01',
    ]);
    expect(r.flow.income).toBe(1000);
    expect(r.buckets[3]?.out).toBe(200);
  });

  it('keeps a 62-day custom range in daily buckets', () => {
    const r = buildReport(accounts, [], 'month', '2026-01-01', '2026-01-01', {
      from: '2026-01-01',
      to: '2026-03-03',
    });

    expect(r.span).toBe('month');
    expect(r.buckets).toHaveLength(62);
  });
});
