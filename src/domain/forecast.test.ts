import { describe, expect, it } from 'vitest';
import { accountBalances, periodSummary, sumBalances } from './balances';
import { account, categories, tx } from './fixtures';
import { project, safeToSpend } from './forecast';

const today = '2026-12-05';
const accounts = [
  account({ id: 'bank', kind: 'bank', openingBalance: 2000000 }),
  account({ id: 'cash', kind: 'cash', openingBalance: 50000 }),
  account({ id: 'save', kind: 'savings', openingBalance: 1000000 }),
];

describe('balances', () => {
  const transactions = [
    tx({ kind: 'expense', amount: 35000, date: '2026-12-02' }),
    tx({ kind: 'income', amount: 100000, date: '2026-12-03', accountId: 'cash' }),
    tx({
      kind: 'transfer',
      amount: 200000,
      date: '2026-12-04',
      accountId: 'bank',
      toAccountId: 'save',
    }),
    tx({ kind: 'expense', amount: 999999, date: '2026-12-20', status: 'planned' }),
  ];

  it('applies done transactions only, transfers on both sides', () => {
    const balances = accountBalances(accounts, transactions);
    expect(balances.get('bank')).toBe(2000000 - 35000 - 200000);
    expect(balances.get('cash')).toBe(150000);
    expect(balances.get('save')).toBe(1200000);
    expect(sumBalances(accounts, balances)).toBe(2000000 + 50000 + 1000000 - 35000 + 100000);
  });

  it('keeps transfers out of income and spending', () => {
    expect(periodSummary(transactions, '2026-12-01', '2026-12-31')).toEqual({
      debt: 0,
      income: 100000,
      expense: 35000,
      net: 65000,
      count: 3,
    });
  });
});

describe('safeToSpend', () => {
  it('spreads what is left after planned payments over the days until the next income', () => {
    const transactions = [
      tx({ kind: 'expense', amount: 1400000, date: '2026-12-08', status: 'planned' }),
      tx({ kind: 'expense', amount: 50000, date: '2026-12-03', status: 'planned' }), // overdue, still due
      tx({
        kind: 'income',
        amount: 4200000,
        date: '2026-12-12',
        status: 'planned',
        categoryId: 'cat-salary',
      }),
      tx({ kind: 'expense', amount: 300000, date: '2026-12-15', status: 'planned' }), // after payday
    ];
    const result = safeToSpend(accounts, transactions, categories, today);
    expect(result.spendable).toBe(2050000);
    expect(result.committed).toBe(1450000);
    expect(result.available).toBe(600000);
    expect(result.days).toBe(7);
    expect(result.daily).toBe(Math.floor(600000 / 7));
    expect(result.nextIncome?.categoryId).toBe('cat-salary');
  });

  it('falls back to the end of the month and never counts income before it arrives', () => {
    const result = safeToSpend(accounts, [], categories, today);
    expect(result.until).toBe('2027-01-01');
    expect(result.days).toBe(27);
    expect(result.nextIncome).toBeUndefined();
  });

  it('lets only the salary end the period — a small payment before payday does not inflate the answer', () => {
    const transactions = [
      tx({
        kind: 'income',
        amount: 400000,
        date: '2026-12-08',
        status: 'planned',
        categoryId: 'cat-side-income',
      }),
      tx({ kind: 'expense', amount: 1500000, date: '2026-12-20', status: 'planned' }),
      tx({
        kind: 'income',
        amount: 4200000,
        date: '2026-12-30',
        status: 'planned',
        categoryId: 'cat-salary',
      }),
    ];
    const result = safeToSpend(accounts, transactions, categories, today);
    expect(result.until).toBe('2026-12-30');
    expect(result.days).toBe(25);
    expect(result.committed).toBe(1500000);
    expect(result.daily).toBe(Math.floor((2050000 - 1500000) / 25));
  });

  it('ignores other planned income when no salary is planned', () => {
    const transactions = [
      tx({
        kind: 'income',
        amount: 400000,
        date: '2026-12-08',
        status: 'planned',
        categoryId: 'cat-side-income',
      }),
    ];
    const result = safeToSpend(accounts, transactions, categories, today);
    expect(result.until).toBe('2027-01-01');
    expect(result.nextIncome).toBeUndefined();
    expect(result.daily).toBe(Math.floor(2050000 / 27));
  });

  it('reports a shortfall instead of a negative daily amount', () => {
    const transactions = [
      tx({ kind: 'expense', amount: 3000000, date: '2026-12-10', status: 'planned' }),
    ];
    const result = safeToSpend(accounts, transactions, categories, today);
    expect(result.available).toBe(2050000 - 3000000);
    expect(result.daily).toBe(0);
  });

  it('treats money moved into savings as leaving the spendable pot', () => {
    const transactions = [
      tx({
        kind: 'transfer',
        amount: 500000,
        date: '2026-12-06',
        status: 'planned',
        toAccountId: 'save',
      }),
    ];
    expect(safeToSpend(accounts, transactions, categories, today).committed).toBe(500000);
  });
});

describe('project', () => {
  it('walks the spendable balance forward day by day', () => {
    const transactions = [
      tx({ kind: 'expense', amount: 1400000, date: '2026-12-07', status: 'planned' }),
      tx({ kind: 'income', amount: 4200000, date: '2026-12-08', status: 'planned' }),
    ];
    const points = project(accounts, transactions, today, 5);
    expect(points.map((p) => p.date)).toEqual([
      '2026-12-05',
      '2026-12-06',
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
    ]);
    expect(points.map((p) => p.balance)).toEqual([2050000, 2050000, 650000, 4850000, 4850000]);
    expect(points[2]?.events).toHaveLength(1);
  });
});
