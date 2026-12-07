import { describe, expect, it } from 'vitest';
import {
  budgetMonth,
  byUrgency,
  moveBetween,
  roundUp,
  suggestAmount,
  suggestBudgets,
} from './budget';
import { demoLedger } from './demo';
import { snapshotSchema } from './schema';
import type { Account, Budget, Transaction } from './types';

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

describe('budgetMonth', () => {
  const ledger: Transaction[] = [
    tx({ kind: 'income', amount: 30000000, date: '2026-12-01', categoryId: 'cat-salary' }),
    tx({ amount: 600000, date: '2026-12-03', categoryId: 'cat-groceries' }),
    tx({ amount: 250000, date: '2026-12-05', categoryId: 'cat-dining', accountId: 'card' }),
    tx({ amount: 90000, date: '2026-12-20', categoryId: 'cat-bills', status: 'planned' }),
    // A plan that slipped by without happening counts nowhere.
    tx({ amount: 40000, date: '2026-12-02', categoryId: 'cat-bills', status: 'planned' }),
    tx({ amount: 100000, date: '2026-12-04', categoryId: 'cat-health' }),
    tx({
      kind: 'transfer',
      amount: 385000,
      accountId: 'bank',
      toAccountId: 'loan',
      date: '2026-12-12',
      status: 'planned',
    }),
    tx({
      kind: 'transfer',
      amount: 1000000,
      accountId: 'bank',
      toAccountId: 'save',
      date: '2026-12-02',
    }),
    // Savings paying the loan moves money between two reserved places: not reserved twice.
    tx({
      kind: 'transfer',
      amount: 200000,
      accountId: 'save',
      toAccountId: 'loan',
      date: '2026-12-02',
    }),
    tx({ amount: 999999, date: '2026-11-30', categoryId: 'cat-groceries' }),
  ];
  const budgets: Budget[] = [
    { categoryId: 'cat-groceries', amount: 900000 },
    { categoryId: 'cat-dining', amount: 300000 },
    { categoryId: 'cat-bills', amount: 200000 },
  ];
  const month = budgetMonth(budgets, accounts, ledger, '2026-12-15', '2026-12-06');

  it('splits the income into envelopes, loans and savings, and what is left', () => {
    expect(month.income).toBe(30000000);
    expect(month.budgeted).toBe(1400000);
    expect(month.reserved).toBe(385000 + 1000000);
    expect(month.free).toBe(30000000 - 1400000 - 1385000);
    expect(month.pace).toBeCloseTo(6 / 31);
  });

  it('reads each envelope against how much of the month has gone by', () => {
    const [groceries, dining, bills] = month.envelopes;
    expect(groceries).toMatchObject({ spent: 600000, left: 300000, status: 'fast' });
    expect(dining).toMatchObject({ spent: 250000, status: 'fast' });
    expect(bills).toMatchObject({ spent: 0, planned: 90000, status: 'ok' });
    expect(month.spent).toBe(850000);
  });

  it('knows a bill paid at the start of the month is not running fast', () => {
    const rent = ['2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01'].map((date) =>
      tx({ amount: 1750000, date, categoryId: 'cat-housing' }),
    );
    const [envelope] = budgetMonth(
      [{ categoryId: 'cat-housing', amount: 1750000 }],
      accounts,
      rent,
      '2026-12-06',
      '2026-12-06',
    ).envelopes;
    expect(envelope).toMatchObject({ spent: 1750000, left: 0, share: 1, status: 'ok' });
    // Spending that usually spreads over the month still counts as fast this early.
    expect(month.envelopes[0]?.share).toBeCloseTo(6 / 31);
  });

  it('lists spending that has no envelope', () => {
    expect(month.unbudgeted).toEqual([{ categoryId: 'cat-health', spent: 100000 }]);
  });

  it('marks an envelope that went over', () => {
    const tight = budgetMonth(
      [{ categoryId: 'cat-dining', amount: 200000 }],
      accounts,
      ledger,
      '2026-12-01',
      '2026-12-06',
    );
    expect(tight.envelopes[0]).toMatchObject({ status: 'over', left: -50000 });
  });

  it('warns when what is left does not cover what is still planned', () => {
    const { envelopes } = budgetMonth(
      [
        { categoryId: 'cat-groceries', amount: 5000000 },
        { categoryId: 'cat-bills', amount: 80000 },
        { categoryId: 'cat-dining', amount: 200000 },
      ],
      accounts,
      ledger,
      '2026-12-01',
      '2026-12-06',
    );
    expect(envelopes[1]).toMatchObject({ spent: 0, planned: 90000, left: 80000, status: 'short' });
    expect(byUrgency(envelopes).map((e) => e.status)).toEqual(['over', 'short', 'ok']);
  });

  it('judges a past month as a whole', () => {
    const past = budgetMonth(budgets, accounts, ledger, '2026-11-10', '2026-12-06');
    expect(past.pace).toBe(1);
    expect(past.envelopes[0]).toMatchObject({ spent: 999999, status: 'over' });
    expect(past.envelopes[1]).toMatchObject({ spent: 0, status: 'ok' });
  });
});

describe('budget suggestions', () => {
  const history: Transaction[] = [
    tx({ amount: 400000, date: '2026-09-10', categoryId: 'cat-groceries' }),
    tx({ amount: 520000, date: '2026-10-10', categoryId: 'cat-groceries' }),
    tx({ amount: 610000, date: '2026-11-10', categoryId: 'cat-groceries' }),
    tx({ amount: 90000, date: '2026-11-12', categoryId: 'cat-fun' }),
    tx({ amount: 5000000, date: '2026-08-10', categoryId: 'cat-fun' }),
    tx({ amount: 300000, date: '2026-12-02', categoryId: 'cat-groceries' }),
    tx({ amount: 70000, date: '2026-11-02' }),
  ];

  it('averages the three full months before and rounds up', () => {
    expect(suggestAmount(history, 'cat-groceries', '2026-12-06')).toBe(510000);
    expect(suggestBudgets(history, '2026-12-06')).toEqual([
      { categoryId: 'cat-groceries', amount: 510000 },
      { categoryId: 'cat-fun', amount: 30000 },
    ]);
    expect(suggestBudgets([], '2026-12-06')).toEqual([]);
  });

  it('rounds to friendly steps', () => {
    expect(roundUp(4321)).toBe(4500);
    expect(roundUp(12345)).toBe(13000);
    expect(roundUp(123456)).toBe(125000);
    expect(roundUp(1234567)).toBe(1240000);
  });
});

describe('moving between envelopes', () => {
  const list: Budget[] = [
    { categoryId: 'a', amount: 1000 },
    { categoryId: 'b', amount: 500 },
  ];
  it('moves part of a limit, never below zero', () => {
    expect(moveBetween(list, 'a', 'b', 300)).toEqual([
      { categoryId: 'a', amount: 700 },
      { categoryId: 'b', amount: 800 },
    ]);
    expect(moveBetween(list, 'a', 'b', 5000)).toEqual([
      { categoryId: 'a', amount: 0 },
      { categoryId: 'b', amount: 1500 },
    ]);
    expect(moveBetween(list, 'a', 'a', 300)).toEqual(list);
    expect(moveBetween(list, 'x', 'b', 300)).toEqual(list);
  });
});

describe('backups', () => {
  it('keep an envelope that a move emptied', () => {
    const ledger = demoLedger('2026-12-06', 'en');
    const [first, second] = ledger.meta.budgets ?? [];
    if (!first || !second) throw new Error('The demo has no envelopes.');
    ledger.meta.budgets = moveBetween(
      ledger.meta.budgets ?? [],
      first.categoryId,
      second.categoryId,
      first.amount,
    );
    expect(ledger.meta.budgets.find((b) => b.categoryId === first.categoryId)?.amount).toBe(0);
    expect(snapshotSchema.safeParse(ledger).success).toBe(true);
  });
});
