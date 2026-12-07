import { describe, expect, it } from 'vitest';
import { amountToInput, formatMoney, parseAmount } from './money';

describe('parseAmount', () => {
  it.each([
    ['350', 35000],
    ['1.250', 125000],
    ['1,250', 125000],
    ['1.250,50', 125050],
    ['1,250.50', 125050],
    ['4.50', 450],
    ['85,5', 8550],
    ['12.345.678', 1234567800],
    ['2,5 bin', 250000],
    ['3k', 300000],
    ['1.5k', 150000],
    ['₺120', 12000],
    ['120 TL', 12000],
    ['-80', -8000],
    ['+42000', 4200000],
  ])('%s → %i', (input, expected) => {
    expect(parseAmount(input)).toBe(expected);
  });

  it.each(['', 'abc', '1.2.3', ',5', 'a101', '12,345,6'])('rejects %s', (input) => {
    expect(parseAmount(input)).toBeNull();
  });
});

describe('formatMoney', () => {
  it('follows the locale and drops ,00 on whole amounts', () => {
    expect(formatMoney(124000, { currency: 'TRY', locale: 'tr-TR' })).toBe('₺1.240');
    expect(formatMoney(124050, { currency: 'TRY', locale: 'tr-TR' })).toBe('₺1.240,50');
    expect(formatMoney(124050, { currency: 'USD', locale: 'en-US' })).toBe('$1,240.50');
  });

  it('uses a true minus sign and an explicit plus when asked', () => {
    expect(formatMoney(-5000, { currency: 'TRY', locale: 'tr-TR' })).toBe('−₺50');
    expect(formatMoney(5000, { currency: 'EUR', locale: 'en-US', signDisplay: 'always' })).toBe(
      '+€50',
    );
  });
});

describe('amountToInput', () => {
  it('writes a plain number for the field', () => {
    expect(amountToInput(124050, 'tr')).toBe('1240,5');
    expect(amountToInput(124000, 'en')).toBe('1240');
    expect(amountToInput(5, 'en')).toBe('0.05');
  });
  it('writes short Turkish amounts in words and keeps the English short form', () => {
    const tr = { currency: 'TRY', locale: 'tr-TR', compact: true };
    expect(formatMoney(7_500_000, tr)).toBe('₺75 bin');
    expect(formatMoney(150_000_000, tr)).toBe('₺1,5 milyon');
    expect(formatMoney(-300_000, tr)).toBe('−₺3 bin');
    expect(formatMoney(300_000, { ...tr, signDisplay: 'exceptZero' })).toBe('+₺3 bin');
    expect(formatMoney(7_500_000, { currency: 'USD', locale: 'en-US', compact: true })).toBe(
      '$75K',
    );
  });
});
