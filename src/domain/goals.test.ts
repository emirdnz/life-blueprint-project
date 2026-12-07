import { describe, expect, it } from 'vitest';
import { evenParts, goalStates, monthsUntil } from './goals';
import type { Account, Goal, Transaction } from './types';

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
const accounts = [account('bank', 'bank'), account('card', 'card'), account('save', 'savings')];
let n = 0;
const move = (p: Partial<Transaction>): Transaction => ({
  id: `t${(n += 1)}`,
  kind: 'transfer',
  amount: 0,
  accountId: 'bank',
  toAccountId: 'save',
  date: '2026-12-01',
  status: 'done',
  note: '',
  createdAt: stamp,
  updatedAt: stamp,
  ...p,
});
const goal: Goal = {
  id: 'g1',
  name: 'Tatil',
  target: 6000000,
  due: '2027-06-30',
  createdAt: stamp,
};

describe('goals', () => {
  it('adds money moved toward a goal and takes off what came back out', () => {
    const ledger = [
      move({ amount: 1000000, date: '2026-10-01', goalId: 'g1' }),
      move({ amount: 1500000, date: '2026-11-01', goalId: 'g1' }),
      move({
        amount: 500000,
        date: '2026-11-20',
        goalId: 'g1',
        accountId: 'save',
        toAccountId: 'bank',
      }),
      move({ amount: 999999, date: '2026-11-05' }),
      move({ amount: 800000, date: '2027-01-01', status: 'planned', goalId: 'g1' }),
      move({ amount: 800000, date: '2026-11-30', status: 'planned', goalId: 'g1' }),
    ];
    const [state] = goalStates([goal], accounts, ledger, '2026-12-06');
    expect(state).toMatchObject({ saved: 2000000, planned: 800000, left: 4000000, onTrack: false });
    expect(state?.progress).toBeCloseTo(1 / 3);
    expect(state?.months).toBe(7);
    // 40.000 over 7 months is 5.714,29: rounded up to whole units, not to a round hundred.
    expect(state?.monthly).toBe(571500);
  });

  it('counts only money that goes into or comes out of savings', () => {
    const ledger = [
      move({ amount: 200000, goalId: 'g1', toAccountId: 'card' }),
      move({ amount: 300000, goalId: 'g1', accountId: 'save', toAccountId: 'save' }),
      move({ amount: 100000, goalId: 'g1' }),
    ];
    const [state] = goalStates([goal], accounts, ledger, '2026-12-06');
    expect(state?.saved).toBe(100000);
  });

  it('is on track when planned transfers cover the rest, and done when reached', () => {
    const planned = Array.from({ length: 6 }, (_, i) =>
      move({ amount: 1000000, date: `2027-0${i + 1}-06`, status: 'planned', goalId: 'g1' }),
    );
    const [onTrack] = goalStates([goal], accounts, planned, '2026-12-06');
    expect(onTrack).toMatchObject({ saved: 0, planned: 6000000, onTrack: true });
    const [reached] = goalStates(
      [goal],
      accounts,
      [move({ amount: 7000000, goalId: 'g1' })],
      '2026-12-06',
    );
    expect(reached).toMatchObject({ left: 0, progress: 1, monthly: null, onTrack: true });
  });

  it('splits a plan into equal monthly parts that add up to the target exactly', () => {
    const sum = (parts: number[]) => parts.reduce((s, p) => s + p, 0);
    expect(evenParts(15000, 6)).toEqual([2500, 2500, 2500, 2500, 2500, 2500]);
    const holiday = evenParts(9000000, 7);
    expect(holiday).toEqual([1285800, 1285800, 1285800, 1285800, 1285800, 1285800, 1285200]);
    expect(sum(holiday)).toBe(9000000);
    const small = evenParts(500, 12);
    expect(small.slice(0, 11).every((p) => p === 42)).toBe(true);
    expect(sum(small)).toBe(500);
    expect(evenParts(5, 12)).toEqual([5]);
    expect(evenParts(700000, 1)).toEqual([700000]);
  });

  it('counts the monthly dates until a due day', () => {
    expect(monthsUntil('2027-01-06', '2027-06-30')).toBe(6);
    expect(monthsUntil('2027-01-31', '2027-02-28')).toBe(2);
    expect(monthsUntil('2027-01-06', '2026-12-31')).toBe(1);
  });
});
