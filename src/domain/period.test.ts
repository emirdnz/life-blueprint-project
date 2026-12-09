import { describe, expect, it } from 'vitest';
import { previousRange, presetRange } from './period';

describe('presetRange', () => {
  it('uses calendar boundaries for this and last month and year', () => {
    expect(presetRange('thisMonth', '2026-12-09')).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
    expect(presetRange('lastMonth', '2026-01-09')).toEqual({
      from: '2025-12-01',
      to: '2025-12-31',
    });
    expect(presetRange('thisYear', '2026-12-09')).toEqual({
      from: '2026-01-01',
      to: '2026-12-31',
    });
  });

  it('includes the selected number of days through today', () => {
    expect(presetRange('last30', '2026-12-09')).toEqual({
      from: '2026-11-10',
      to: '2026-12-09',
    });
    expect(presetRange('last60', '2026-12-09').from).toBe('2026-10-11');
    expect(presetRange('last90', '2026-12-09').from).toBe('2026-09-11');
  });

  it('starts yearly ranges the day after the anniversary, including leap years', () => {
    expect(presetRange('last1y', '2026-12-09')).toEqual({
      from: '2025-12-10',
      to: '2026-12-09',
    });
    expect(presetRange('last2y', '2026-12-09').from).toBe('2024-12-10');
    expect(presetRange('last3y', '2026-12-09').from).toBe('2023-12-10');
    expect(presetRange('last1y', '2024-02-29').from).toBe('2023-03-01');
  });
});

describe('previousRange', () => {
  it('returns the immediately preceding inclusive interval of equal length', () => {
    expect(previousRange('2026-12-01', '2026-12-09')).toEqual({
      from: '2026-11-22',
      to: '2026-11-30',
    });
    expect(previousRange('2026-01-01', '2026-01-31')).toEqual({
      from: '2025-12-01',
      to: '2025-12-31',
    });
  });
});
