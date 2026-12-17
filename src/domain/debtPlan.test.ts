import { describe, expect, it } from 'vitest';
import { accountBalances } from './balances';
import { planOf, splitDebt, sumPrincipal } from './debtPlan';
import { account, categories, tx } from './fixtures';
import { cardPayments, project, safeToSpend } from './forecast';
import { nextPayment, postpone } from './postpone';

const today = '2026-12-16';
let made = 0;
const makeId = () => `made-${(made += 1)}`;
const bank = account({ id: 'bank', kind: 'bank', openingBalance: 2000000 });
const card = account({ id: 'card', kind: 'card', openingBalance: -1000000, dueDay: 25 });
const part = (over: Omit<Parameters<typeof tx>[0], 'kind'>) =>
  tx({ status: 'planned', accountId: 'bank', ...over, kind: 'transfer' });

describe('splitDebt', () => {
  it('adds up to the debt exactly, whatever does not divide goes to the first part', () => {
    const parts = splitDebt(
      part({ amount: 1000000, toAccountId: 'card', date: '2026-12-25' }),
      3,
      today,
      makeId,
    );
    expect(parts.map((p) => p.amount)).toEqual([333334, 333333, 333333]);
    expect(parts.map((p) => p.date)).toEqual(['2026-12-25', '2027-01-25', '2027-02-25']);
    expect(parts.every((p) => p.status === 'planned')).toBe(true);
  });

  it('keeps a last single part in the plan', () => {
    const [only] = splitDebt(
      part({ amount: 85000, toAccountId: 'card', date: '2026-12-25' }),
      1,
      today,
      makeId,
    );
    expect(only?.series).toMatchObject({ index: 1, count: 1, mode: 'split' });
  });
});

describe('a card paid in instalments', () => {
  const parts = splitDebt(
    part({ amount: 510000, toAccountId: 'card', date: '2026-12-25' }),
    6,
    today,
    makeId,
  );

  it('expects only the rest of the debt on the due day', () => {
    expect(cardPayments([bank, card], parts, today)).toMatchObject([
      { amount: 490000, date: '2026-12-25' },
    ]);
  });

  it('expects nothing more when the whole debt is in the plan', () => {
    const whole = { ...card, openingBalance: -510000 };
    expect(cardPayments([bank, whole], parts, today)).toEqual([]);
  });

  it('takes one part and the rest out of the bank this month, not the whole debt', () => {
    const whole = { ...card, openingBalance: -510000 };
    expect(safeToSpend([bank, whole], parts, categories, today).committed).toBe(85000);
    expect(safeToSpend([bank, card], parts, categories, today).committed).toBe(85000 + 490000);
    const points = project([bank, card], parts, today, 30);
    expect(points.at(-1)!.balance).toBe(2000000 - 85000 - 490000);
  });

  it('is paid off by its parts, and the interest of a late one pays off nothing', () => {
    const whole = { ...card, openingBalance: -510000 };
    const [first, ...rest] = parts;
    const late = postpone(first!, '2027-01-25', 9000);
    expect(sumPrincipal([late, ...rest])).toBe(510000);
    expect(cardPayments([bank, whole], [late, ...rest], today)).toEqual([]);
    const paid = [late, ...rest].map((p) => ({ ...p, status: 'done' as const }));
    const balances = accountBalances([bank, whole], paid);
    expect(balances.get('card')).toBe(0);
    expect(balances.get('bank')).toBe(2000000 - 510000 - 9000);
  });

  it('gives way, as a whole, to a payment the person planned on their own', () => {
    const own = part({ amount: 200000, toAccountId: 'card', date: '2026-12-20' });
    expect(cardPayments([bank, card], [own, ...parts], today)).toEqual([]);
    expect(planOf(card, [own, ...parts])).toHaveLength(6);
  });
});

describe('nextPayment', () => {
  it('is whichever comes first: the rest on the due day, or the next part', () => {
    const later = splitDebt(
      part({ amount: 510000, toAccountId: 'card', date: '2027-01-10' }),
      6,
      today,
      makeId,
    );
    expect(nextPayment('card', [bank, card], later, today)).toMatchObject({
      stored: false,
      tx: { amount: 490000, date: '2026-12-25' },
    });
    const sooner = later.map((p, i) => (i === 0 ? { ...p, date: '2026-12-20' } : p));
    expect(nextPayment('card', [bank, card], sooner, today)).toMatchObject({
      stored: true,
      tx: { amount: 85000, date: '2026-12-20' },
    });
  });

  it('follows a person both ways: what I pay them, and what they pay me', () => {
    const friend = account({ id: 'friend', kind: 'person', openingBalance: 5000000 });
    const back = splitDebt(
      tx({
        kind: 'transfer',
        status: 'planned',
        amount: 5000000,
        accountId: 'friend',
        toAccountId: 'bank',
        date: '2027-01-16',
      }),
      10,
      today,
      makeId,
    );
    expect(planOf(friend, back)).toHaveLength(10);
    expect(nextPayment('friend', [bank, friend], back, today)).toBeUndefined();
    expect(nextPayment('friend', [bank, friend], back, today, 'them')).toMatchObject({
      stored: true,
      tx: { amount: 500000, date: '2027-01-16' },
    });
    // Money that has not arrived is never counted as money to spend.
    expect(safeToSpend([bank, friend], back, categories, today).available).toBe(2000000);
  });
});
