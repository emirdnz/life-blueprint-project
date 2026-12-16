import { describe, expect, it } from 'vitest';
import { isAdvance, isSalary, settleAdvances, toStored } from './advances';
import { accountBalances } from './balances';
import { withBuiltIns } from './categories';
import { account, categories } from './fixtures';
import { project, safeToSpend } from './forecast';
import { splitPlanned } from './series';
import { snapshotSchema } from './schema';
import type { Category, Transaction } from './types';

const category = (key: string) => categories.find((c) => c.key === key)!;
const TODAY = '2026-12-16';
const stamp = '2026-01-01T09:00:00.000Z';

let n = 0;
const income = (
  date: string,
  amount: number,
  key: string,
  extra: Partial<Transaction> = {},
): Transaction => ({
  id: `t${(n += 1)}`,
  kind: 'income',
  amount: amount * 100,
  accountId: 'bank',
  categoryId: `cat-${key}`,
  date,
  status: 'done',
  note: '',
  createdAt: stamp,
  updatedAt: stamp,
  ...extra,
});
const salary = (date: string, amount: number, extra: Partial<Transaction> = {}) =>
  income(date, amount, 'salary', { status: 'planned', ...extra });
const settle = (list: Transaction[], today = TODAY) => settleAdvances(list, categories, today);
const amountOf = (list: Transaction[], id: string) => list.find((tx) => tx.id === id)!.amount / 100;

const bank = account({ id: 'bank' });

describe('isAdvance', () => {
  it('knows an advance by its category, or by its note under a general one', () => {
    expect(isAdvance(income('2026-12-02', 1, 'advance'), category('advance'))).toBe(true);
    expect(
      isAdvance(
        income('2026-12-02', 1, 'other-income', { note: 'AVANS' }),
        category('other-income'),
      ),
    ).toBe(true);
    expect(
      isAdvance(income('2026-12-02', 1, 'salary', { note: 'Maaş avansı' }), category('salary')),
    ).toBe(true);
  });

  it('does not take other income for one', () => {
    const site = income('2026-12-02', 1, 'side-income', { note: 'Web sitesi avansı' });
    expect(isAdvance(site, category('side-income'))).toBe(false);
    const card = income('2026-12-02', 1, 'other-income', { note: 'Nakit avans' });
    expect(isAdvance(card, category('other-income'))).toBe(false);
    const spent = income('2026-12-02', 1, 'other-income', { note: 'avans', kind: 'expense' });
    expect(isAdvance(spent, category('other-income'))).toBe(false);
    expect(isSalary(income('2026-12-02', 1, 'salary'), category('salary'))).toBe(true);
  });
});

describe('settleAdvances', () => {
  it('takes this month’s advances off the salary that is still to come', () => {
    const pay = salary('2026-12-08', 48_000);
    const list = settle([
      income('2026-11-08', 48_000, 'salary'),
      income('2026-12-02', 6_000, 'other-income', { note: 'Avans' }),
      income('2026-12-04', 3_000, 'other-income', { note: 'avans' }),
      income('2026-12-08', 9_000, 'advance'),
      pay,
    ]);
    expect(amountOf(list, pay.id)).toBe(30_000);
    expect(list.at(-1)!.advance).toEqual({ amount: 1_800_000, until: '2026-12-08' });
  });

  it('leaves out advances that belong to the salary before', () => {
    const pay = salary('2026-12-30', 48_000);
    const list = [
      income('2026-11-20', 4_000, 'advance'),
      income('2026-12-01', 48_000, 'salary'),
      pay,
    ];
    expect(amountOf(settle(list), pay.id)).toBe(48_000);
    // No salary has come in yet: the month before payday counts.
    expect(amountOf(settle([income('2026-11-20', 4_000, 'advance'), pay]), pay.id)).toBe(48_000);
    expect(amountOf(settle([income('2026-12-02', 4_000, 'advance'), pay]), pay.id)).toBe(44_000);
  });

  it('touches only the next salary of a monthly series', () => {
    const next = salary('2026-12-30', 48_000);
    const after = salary('2027-01-30', 48_000);
    const list = settle([income('2026-12-10', 5_000, 'advance'), next, after]);
    expect(amountOf(list, next.id)).toBe(43_000);
    expect(amountOf(list, after.id)).toBe(48_000);
  });

  it('carries what does not fit one salary to the next, also after the first came in', () => {
    const next = salary('2026-12-30', 30_000);
    const after = salary('2027-01-30', 30_000);
    const advance = income('2026-12-10', 40_000, 'advance');
    const list = settle([advance, next, after]);
    expect(amountOf(list, next.id)).toBe(0);
    expect(amountOf(list, after.id)).toBe(20_000);
    const came = toStored({ ...list[1]!, status: 'done' });
    expect(amountOf(settle([advance, came, after], '2026-12-31'), after.id)).toBe(20_000);
  });

  it('does not count an advance twice once a late salary comes in', () => {
    const pay = salary('2026-12-08', 48_000);
    const january = salary('2027-01-08', 48_000);
    const advance = income('2026-12-14', 5_000, 'advance');
    const [, late] = settle([advance, pay, january]);
    expect(late!.amount).toBe(4_300_000);
    const came = toStored({ ...late!, status: 'done' });
    expect(came.amount).toBe(4_300_000);
    expect(amountOf(settle([advance, came, january]), january.id)).toBe(48_000);
  });

  it('after part of the salary came in, the rest is not reduced again', () => {
    const pay = salary('2026-12-08', 48_000);
    const advance = income('2026-12-04', 18_000, 'advance');
    const [, left] = settle([advance, pay]);
    const { done, rest } = splitPlanned(left!, 400_000, TODAY, () => 'part');
    const list = settle([advance, toStored(done), toStored(rest!)]);
    expect(amountOf(list, 'part')).toBe(4_000);
    expect(amountOf(list, pay.id)).toBe(26_000);
  });

  it('is undone by writing a plan down: the whole salary comes back', () => {
    const pay = salary('2026-12-08', 48_000);
    const [, left] = settle([income('2026-12-04', 18_000, 'advance'), pay]);
    expect(toStored(left!)).toEqual(pay);
  });

  it('reaches the forecast: the money is there once, not twice', () => {
    const list = [
      income('2026-12-04', 18_000, 'advance'),
      salary('2026-12-20', 48_000, { createdAt: stamp }),
    ];
    const net = settle(list);
    const points = project([bank], net, TODAY, 10);
    expect(points.at(-1)!.balance).toBe(4_800_000);
    expect(safeToSpend([bank], net, categories, TODAY).nextIncome?.amount).toBe(3_000_000);
    expect(accountBalances([bank], net, TODAY).get('bank')).toBe(1_800_000);
  });
});

describe('a backup with advances', () => {
  const snapshot = (transactions: Transaction[]) => ({
    app: 'finans-defterim',
    version: 1,
    exportedAt: stamp,
    meta: {
      currency: 'TRY',
      createdAt: stamp,
      salary: {
        basis: 'monthly',
        rate: 4_800_000,
        payday: 8,
        dailyHours: 7.5,
        overtimeRate: 1.5,
        updatedAt: stamp,
      },
      workDays: [{ date: TODAY, kind: 'work', hours: 8, overtime: 2, updatedAt: stamp }],
      notes: [
        { id: 'n', kind: 'diary', date: TODAY, text: 'x', createdAt: stamp, updatedAt: stamp },
      ],
    },
    accounts: [bank],
    categories,
    transactions,
  });

  it('comes back whole, with the salary, the work log and the journal', () => {
    const empty = income('2026-12-08', 0, 'salary', {
      advance: { amount: 4_800_000, until: TODAY, over: 100 },
    });
    const full = snapshot([empty]);
    expect(snapshotSchema.parse(full)).toEqual(full);
    expect(snapshotSchema.safeParse(snapshot([income(TODAY, 0, 'salary')])).success).toBe(false);
  });
});

describe('withBuiltIns', () => {
  it('adds what an older ledger does not have and keeps the person’s own before “other”', () => {
    const own: Category = {
      id: 'mine',
      kind: 'income',
      name: 'Burs',
      icon: 'star',
      order: 100,
      archived: false,
    };
    const old = categories.filter((c) => !['advance', 'overtime', 'sale'].includes(c.key ?? ''));
    const keys = withBuiltIns([...old, own])
      .filter((c) => c.kind === 'income')
      .map((c) => c.key ?? c.name);
    expect(keys).toEqual([
      'salary',
      'advance',
      'overtime',
      'bonus',
      'side-income',
      'sale',
      'refund',
      'gift-income',
      'Burs',
      'other-income',
    ]);
  });
});
