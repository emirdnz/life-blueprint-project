import { describe, expect, it } from 'vitest';
import { accountBalances } from './balances';
import { addDaysIso } from './dates';
import { demoLedger } from './demo';
import { safeToSpend } from './forecast';
import { snapshotSchema } from './schema';

describe('demo ledger', () => {
  const today = '2026-12-05';
  const demo = demoLedger(today, 'tr');

  it('is a valid backup file', () => {
    expect(snapshotSchema.safeParse(demo).success).toBe(true);
  });

  it('has history, plans and a positive day-to-day answer', () => {
    expect(demo.transactions.some((t) => t.status === 'planned')).toBe(true);
    expect(demo.transactions.filter((t) => t.status === 'done').length).toBeGreaterThan(60);
    const answer = safeToSpend(demo.accounts, demo.transactions, demo.categories, today);
    expect(answer.daily).toBeGreaterThan(0);
    expect(answer.nextIncome).toBeDefined();
  });

  it('stays believable on any day: cash never negative, the card never in credit, never short before payday', () => {
    for (const locale of ['tr', 'en'] as const) {
      const unit = locale === 'tr' ? 100 : 10; // one lira, or ten cents
      for (let i = 0; i < 62; i += 1) {
        const day = addDaysIso('2026-11-20', i);
        const ledger = demoLedger(day, locale);
        const balances = accountBalances(ledger.accounts, ledger.transactions, day);
        expect(balances.get('acc-cash'), `${locale} ${day} cash`).toBeGreaterThanOrEqual(0);
        expect(balances.get('acc-bank'), `${locale} ${day} bank`).toBeGreaterThanOrEqual(0);
        expect(balances.get('acc-card'), `${locale} ${day} card`).toBeLessThanOrEqual(0);
        const answer = safeToSpend(ledger.accounts, ledger.transactions, ledger.categories, day);
        expect(answer.available, `${locale} ${day} available`).toBeGreaterThan(0);
        expect(answer.daily, `${locale} ${day} daily`).toBeGreaterThanOrEqual(150 * unit);
        expect(answer.daily, `${locale} ${day} daily`).toBeLessThanOrEqual(3500 * unit);
      }
    }
  });

  it('is the same for the same day', () => {
    expect(demoLedger(today, 'tr')).toEqual(demo);
  });
});
