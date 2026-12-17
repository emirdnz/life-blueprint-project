import { describe, expect, it } from 'vitest';
import { accountBalances, periodSummary } from './balances';
import { account, categories } from './fixtures';
import { cardPayments, project } from './forecast';
import { nextMonthFor, nextPayment, postpone, takesInterest } from './postpone';
import { buildReport } from './report';
import { snapshotSchema } from './schema';
import { splitPlanned } from './series';
import type { Transaction } from './types';

const TODAY = '2026-12-16';
const stamp = '2026-01-01T09:00:00.000Z';
const bank = account({ id: 'bank', openingBalance: 2_000_000, createdAt: stamp });
const card = account({ id: 'card', kind: 'card', openingBalance: -1_000_000, createdAt: stamp });
const loan = account({ id: 'loan', kind: 'loan', openingBalance: -600_000, createdAt: stamp });
const savings = account({ id: 'save', kind: 'savings', createdAt: stamp });
const accounts = [bank, card, loan, savings];

const pay = (to: string, amount: number, extra: Partial<Transaction> = {}): Transaction => ({
  id: 'p',
  kind: 'transfer',
  amount,
  accountId: 'bank',
  toAccountId: to,
  date: '2026-12-20',
  status: 'planned',
  note: '',
  createdAt: stamp,
  updatedAt: stamp,
  ...extra,
});

describe('postpone', () => {
  it('moves the payment and adds the interest, also a second time', () => {
    const once = postpone(pay('card', 1_000_000), '2027-01-20', 100_000);
    expect(once).toMatchObject({ date: '2027-01-20', amount: 1_100_000 });
    const twice = postpone(once, '2027-02-20', 50_000);
    expect(twice).toMatchObject({ amount: 1_150_000, postponed: { interest: 150_000 } });
  });

  it('finds the next month in which the day is still ahead', () => {
    expect(nextMonthFor('2026-12-20', TODAY)).toBe('2027-01-20');
    expect(nextMonthFor('2026-10-05', TODAY)).toBe('2027-01-05');
  });

  it('asks for interest on debts and bills, not on savings', () => {
    expect(takesInterest(pay('card', 1), accounts)).toBe(true);
    expect(takesInterest(pay('loan', 1), accounts)).toBe(true);
    expect(takesInterest(pay('save', 1), accounts)).toBe(false);
  });
});

describe('a postponed payment', () => {
  const paid = { ...postpone(pay('card', 1_000_000), TODAY, 100_000), status: 'done' as const };

  it('takes all of it from the bank and only the debt off the card', () => {
    const balances = accountBalances(accounts, [paid], TODAY);
    expect(balances.get('bank')).toBe(900_000);
    expect(balances.get('card')).toBe(0);
  });

  it('counts the interest as spending', () => {
    expect(periodSummary([paid], '2026-12-01', '2026-12-31', accounts).expense).toBe(100_000);
    const report = buildReport(accounts, [paid], 'month', TODAY, TODAY);
    expect(report.out).toBe(100_000);
    expect(report.categories).toMatchObject([{ id: 'interest', amount: 100_000 }]);
  });

  it('counts a loan instalment with its interest once', () => {
    const instalment = {
      ...postpone(pay('loan', 200_000), TODAY, 20_000),
      status: 'done' as const,
    };
    expect(accountBalances(accounts, [instalment], TODAY).get('loan')).toBe(-400_000);
    const summary = periodSummary([instalment], '2026-12-01', '2026-12-31', accounts);
    expect(summary).toMatchObject({ expense: 0, debt: 220_000 });
  });

  it('paid in part, pays the interest first and only once', () => {
    const plan = postpone(pay('card', 1_000_000), '2027-01-20', 100_000);
    const { done, rest } = splitPlanned(plan, 300_000, TODAY, () => 'part');
    expect(done.postponed).toEqual({ interest: 100_000 });
    expect(rest!.postponed).toEqual({ interest: 0 });
  });

  it('survives a backup', () => {
    const snapshot = {
      app: 'finans-defterim',
      version: 1,
      exportedAt: stamp,
      meta: { currency: 'TRY', createdAt: stamp },
      accounts,
      categories,
      transactions: [paid],
    };
    expect(snapshotSchema.parse(snapshot).transactions[0]!.postponed).toEqual({
      interest: 100_000,
    });
  });
});

describe('nextPayment', () => {
  it('is the card’s expected payment until one is planned', () => {
    expect(nextPayment('card', accounts, [], TODAY)).toMatchObject({
      stored: false,
      tx: { amount: 1_000_000, date: '2026-12-31' },
    });
    const moved = postpone(pay('card', 1_000_000), '2027-01-31', 0);
    expect(nextPayment('card', accounts, [moved], TODAY)).toEqual({ stored: true, tx: moved });
  });

  it('adds spending made after it was put off to that payment', () => {
    const moved = postpone(pay('card', 1_000_000), '2027-01-31', 100_000);
    const spent = pay('card', 50_000, {
      id: 'e',
      kind: 'expense',
      accountId: 'card',
      toAccountId: undefined,
      categoryId: 'food',
      date: TODAY,
      status: 'done',
    });
    expect(cardPayments(accounts, [moved], TODAY)).toEqual([]);
    expect(cardPayments(accounts, [moved, spent], TODAY)).toMatchObject([
      { amount: 50_000, date: '2027-01-31', toAccountId: 'card' },
    ]);
  });

  it('still lets a payment the person planned replace the forecast', () => {
    expect(cardPayments(accounts, [pay('card', 300_000)], TODAY)).toEqual([]);
  });

  it('takes the postponed one out of this month’s forecast', () => {
    const moved = postpone(pay('card', 1_000_000), '2027-01-31', 100_000);
    expect(project(accounts, [], TODAY, 20).at(-1)!.balance).toBe(1_000_000);
    expect(project(accounts, [moved], TODAY, 20).at(-1)!.balance).toBe(2_000_000);
  });
});
