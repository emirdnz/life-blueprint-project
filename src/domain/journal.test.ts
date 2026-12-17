import { describe, expect, it } from 'vitest';
import { daysLeft, MAX_STEPS, plansDueSoon, stepProgress, weekOf, weekStart } from './journal';
import { snapshotSchema } from './schema';
import type { Note } from './types';

const TODAY = '2026-12-17';
const stamp = '2026-12-01T09:00:00.000Z';
const note = (extra: Partial<Note>): Note => ({
  id: 'n',
  kind: 'plan',
  date: TODAY,
  text: 'Ehliyet al',
  createdAt: stamp,
  updatedAt: stamp,
  ...extra,
});

describe('plans due soon', () => {
  it('lists open plans within two weeks or past, the nearest first', () => {
    const notes = [
      note({ id: 'far', date: '2027-02-01' }),
      note({ id: 'soon', date: '2026-12-24' }),
      note({ id: 'late', date: '2026-12-10' }),
      note({ id: 'done', date: '2026-12-20', done: true }),
      note({ id: 'diary', kind: 'diary', date: '2026-12-18' }),
    ];
    expect(plansDueSoon(notes, TODAY).map((n) => n.id)).toEqual(['late', 'soon']);
  });

  it('counts the days left, below zero once passed', () => {
    expect(daysLeft(note({ date: '2026-12-24' }), TODAY)).toBe(7);
    expect(daysLeft(note({ date: TODAY }), TODAY)).toBe(0);
    expect(daysLeft(note({ date: '2026-12-10' }), TODAY)).toBe(-7);
  });
});

describe('steps', () => {
  it('counts the steps done', () => {
    expect(stepProgress(note({}))).toEqual({ done: 0, total: 0 });
    const steps = [
      { id: 'a', text: 'Kursa yazıl', done: true },
      { id: 'b', text: 'Sınava gir' },
    ];
    expect(stepProgress(note({ steps }))).toEqual({ done: 1, total: 2 });
  });
});

describe('week', () => {
  it('starts on Monday', () => {
    expect(weekStart('2026-12-17')).toBe('2026-12-14');
    expect(weekStart('2026-12-14')).toBe('2026-12-14');
    expect(weekStart('2026-12-20')).toBe('2026-12-14');
  });

  it('puts each note and plan on its day', () => {
    const days = weekOf(
      [
        note({ id: 'd1', kind: 'diary', date: '2026-12-15' }),
        note({ id: 'p1', date: '2026-12-20' }),
        note({ id: 'out', kind: 'diary', date: '2026-12-21' }),
      ],
      '2026-12-14',
    );
    expect(days.map((d) => d.date)).toEqual([
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
    ]);
    expect(days[1]!.diary.map((n) => n.id)).toEqual(['d1']);
    expect(days[6]!.plans.map((n) => n.id)).toEqual(['p1']);
    expect(days.flatMap((d) => [...d.diary, ...d.plans]).some((n) => n.id === 'out')).toBe(false);
  });
});

describe('a backup', () => {
  it('keeps tags, steps and the linked savings goal', () => {
    const plan = note({
      steps: [{ id: 's', text: 'Kursa yazıl', done: true }],
      goalId: 'g1',
    });
    const diary = note({ id: 'd', kind: 'diary', tags: ['work', 'health'] });
    const parsed = snapshotSchema.parse({
      app: 'finans-defterim',
      version: 1,
      exportedAt: stamp,
      meta: { currency: 'TRY', createdAt: stamp, notes: [plan, diary] },
      accounts: [],
      categories: [],
      transactions: [],
    });
    expect(parsed.meta.notes).toEqual([plan, diary]);
  });
});

describe('the step limit', () => {
  it('is the one a backup accepts', () => {
    const steps = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `s${i}`, text: 'x' }));
    const backup = (n: number) => ({
      app: 'finans-defterim',
      version: 1,
      exportedAt: stamp,
      meta: { currency: 'TRY', createdAt: stamp, notes: [note({ steps: steps(n) })] },
      accounts: [],
      categories: [],
      transactions: [],
    });
    expect(snapshotSchema.safeParse(backup(MAX_STEPS)).success).toBe(true);
    expect(snapshotSchema.safeParse(backup(MAX_STEPS + 1)).success).toBe(false);
  });
});
