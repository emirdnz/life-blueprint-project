import { describe, expect, it } from 'vitest';
import { account, categories, tx } from './fixtures';
import { cardPayments, nextDueDate, project, safeToSpend } from './forecast';

const today = '2026-12-09';
const bank = account({ id: 'bank', kind: 'bank', openingBalance: 1000000 });
const card = account({ id: 'qnb', kind: 'card', openingBalance: -1400000, dueDay: 20 });
const salary = categories.find((c) => c.key === 'salary')!;
const pay = tx({
  kind: 'income',
  amount: 3500000,
  date: '2026-12-11',
  status: 'planned',
  categoryId: salary.id,
});

describe('card debt', () => {
  it('is not taken out of today’s money: it leaves the bank on the due day', () => {
    const answer = safeToSpend([bank, card], [pay], categories, today);
    expect(answer.spendable).toBe(1000000);
    expect(answer.committed).toBe(0);
    expect(answer.available).toBe(1000000);
  });

  it('shows up on the chart on its due day, not today', () => {
    const points = project([bank, card], [pay], today, 30);
    expect(points[0]!.balance).toBe(1000000);
    const due = points.find((p) => p.date === '2026-12-20')!;
    expect(due.balance).toBe(1000000 + 3500000 - 1400000);
  });

  it('counts before payday when it is due before payday', () => {
    const early = { ...card, dueDay: 10 };
    const answer = safeToSpend([bank, early], [pay], categories, today);
    expect(answer.committed).toBe(1400000);
    expect(answer.available).toBe(1000000 - 1400000);
  });

  it('falls on the month’s end when no due day is set', () => {
    const plain = { ...card, dueDay: undefined };
    expect(cardPayments([bank, plain], [], today)[0]?.date).toBe('2026-12-31');
  });

  it('gives way to a payment the person planned themselves', () => {
    const planned = tx({
      kind: 'transfer',
      amount: 500000,
      date: '2026-12-15',
      status: 'planned',
      toAccountId: 'qnb',
    });
    expect(cardPayments([bank, card], [planned], today)).toEqual([]);
  });

  it('is nothing when the card owes nothing', () => {
    expect(cardPayments([bank, { ...card, openingBalance: 0 }], [], today)).toEqual([]);
  });
});

describe('nextDueDate', () => {
  it('is this month while the day is ahead, today included', () => {
    expect(nextDueDate(20, '2026-12-09')).toBe('2026-12-20');
    expect(nextDueDate(9, '2026-12-09')).toBe('2026-12-09');
  });
  it('moves to next month, across the year', () => {
    expect(nextDueDate(5, '2026-12-09')).toBe('2027-01-05');
  });
  it('uses the last day of a short month', () => {
    expect(nextDueDate(31, '2027-02-10')).toBe('2027-02-28');
    expect(nextDueDate(31, '2027-01-31')).toBe('2027-01-31');
  });
});
