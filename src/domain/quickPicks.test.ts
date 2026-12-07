import { describe, expect, it } from 'vitest';
import { account, categories } from './fixtures';
import { parseQuickEntry } from './quickEntry';
import { applyPicks, keepPicks, type QuickPicks } from './quickPicks';

const today = '2026-12-05';
const accounts = [
  account({ id: 'cash', name: 'Nakit', kind: 'cash', order: 0 }),
  account({ id: 'card', name: 'Kredi kartı', kind: 'card', order: 1 }),
];
const byId = new Map(categories.map((c) => [c.id, c]));
const parse = (text: string) => parseQuickEntry(text, { today, categories, accounts });
const merge = (text: string, picks: QuickPicks) => applyPicks(parse(text), picks, today, byId);
/** What is saved when the text goes through these steps after the picks were made. */
const type = (steps: readonly string[], picks: QuickPicks) => {
  let before = steps[0] ?? '';
  let kept = picks;
  for (const text of steps.slice(1)) {
    kept = keepPicks(parse(before), parse(text), kept);
    before = text;
  }
  return merge(before, kept);
};
/** One step for every key, from an empty line. */
const keys = (text: string) => Array.from({ length: text.length + 1 }, (_, n) => text.slice(0, n));

describe('quick entry picks', () => {
  it('build an entry without typing anything', () => {
    expect(
      merge('', { amount: 35000, categoryId: 'cat-groceries', accountId: 'card' }),
    ).toMatchObject({
      kind: 'expense',
      amount: 35000,
      categoryId: 'cat-groceries',
      accountId: 'card',
      date: today,
      status: 'done',
    });
  });

  it('win over the text, and drop a category of the other kind', () => {
    expect(merge('market 350', { kind: 'income' })).toMatchObject({
      kind: 'income',
      amount: 35000,
      categoryId: undefined,
    });
    expect(merge('350', { categoryId: 'cat-salary' })).toMatchObject({ kind: 'income' });
  });

  it('decide between done and planned by the picked day', () => {
    expect(merge('yarın kira 900', { date: today })).toMatchObject({ date: today, status: 'done' });
    expect(merge('kira 900', { date: '2026-12-09' })).toMatchObject({ status: 'planned' });
    expect(merge('kira 900 planla', { date: today })).toMatchObject({ status: 'planned' });
  });

  it('never bring back an amount that was cleared by hand', () => {
    expect(merge('market 350', { amount: null }).amount).toBeNull();
    expect(type(['market 350', 'market 35'], { amount: null }).amount).toBe(3500);
  });

  it('give way to what is typed after them', () => {
    const picks: QuickPicks = { accountId: 'card', amount: 100, date: '2026-12-01' };
    expect(keepPicks(parse('market'), parse('market n'), picks)).toEqual(picks);
    expect(type(['market', 'market nakit 350 dün'], picks)).toMatchObject({
      accountId: 'cash',
      amount: 35000,
      date: '2026-12-04',
    });
    expect(type(keys('bugün market 350'), { date: '2026-12-06' })).toMatchObject({
      date: today,
      status: 'done',
    });
  });

  it('survive words that only look like something else halfway', () => {
    expect(type(keys('market 15 aralık'), { amount: 5000 })).toMatchObject({
      amount: 5000,
      date: '2026-12-15',
    });
    expect(type(keys('2 gün önce market'), { amount: 5000 })).toMatchObject({
      amount: 5000,
      date: '2026-12-03',
    });
    expect(type(keys('mont 900'), { date: '2026-12-01' })).toMatchObject({
      amount: 90000,
      date: '2026-12-01',
    });
    expect(type(keys('evrak 90'), { categoryId: 'cat-education' })).toMatchObject({
      categoryId: 'cat-education',
    });
    // Going back to an amount typed earlier is still typing: the pick does not return.
    expect(type(['350', '3500', '350'], { amount: 5000 }).amount).toBe(35000);
  });

  it('forget a replaced pick once there is a newer one', () => {
    const typed = keepPicks(parse(''), parse('market'), { kind: 'income' });
    const again = keepPicks(parse('market'), parse(''), { ...typed, categoryId: 'cat-transport' });
    expect(again).toEqual({ categoryId: 'cat-transport' });
  });
});
