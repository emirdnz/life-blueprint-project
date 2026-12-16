import { describe, expect, it } from 'vitest';
import { amountToInput, formatMoney, parseAmount, typeAmount } from './money';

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
  it('writes a grouped number for the field', () => {
    expect(amountToInput(124050, 'tr')).toBe('1.240,5');
    expect(amountToInput(124000, 'en')).toBe('1,240');
    expect(amountToInput(15_000_000, 'tr')).toBe('150.000');
    expect(amountToInput(-99_999_99, 'tr')).toBe('-99.999,99');
    expect(amountToInput(5, 'en')).toBe('0.05');
    for (const amount of [5, 100, 124_000, 124_050, 100_000_000, -250_000])
      for (const locale of ['tr', 'en'])
        expect(parseAmount(amountToInput(amount, locale))).toBe(amount);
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

/** Types the keys one by one at the end of the field, as a person does. */
const typed = (keys: string, locale: string, from = '') =>
  [...keys].reduce((state, key) => typeAmount(state.text + key, state, locale), {
    text: from,
    soft: false,
  }).text;

describe('typeAmount', () => {
  it('groups the thousands while the digits come in', () => {
    expect(typed('150000', 'tr')).toBe('150.000');
    expect(typed('1500000', 'tr')).toBe('1.500.000');
    expect(typed('150000', 'en')).toBe('150,000');
    expect(typed('350', 'tr')).toBe('350');
  });

  it('takes cents with the comma or the point, two digits at most', () => {
    expect(typed('1240,5', 'tr')).toBe('1.240,5');
    expect(typed('1240.50', 'tr')).toBe('1.240,50');
    expect(typed('1240.509', 'en')).toBe('1,240.50');
    expect(typed('0,05', 'tr')).toBe('0,05');
    expect(typed(',5', 'tr')).toBe('0,5');
  });

  it('understands someone who types the grouping by hand', () => {
    expect(typed('150.000', 'tr')).toBe('150.000');
    expect(typed('1.500.000', 'tr')).toBe('1.500.000');
    expect(typed('1.500.000,25', 'tr')).toBe('1.500.000,25');
    expect(typed('1,500,000', 'en')).toBe('1,500,000');
  });

  it('regroups after a digit is deleted or put in the middle', () => {
    const at = (text: string) => ({ text, soft: false });
    expect(typeAmount('150.00', at('150.000'), 'tr').text).toBe('15.000');
    expect(typeAmount('1.2', at('1.24'), 'tr').text).toBe('12');
    expect(typeAmount('1950.000', at('150.000'), 'tr').text).toBe('1.950.000');
    expect(typeAmount('', at('5'), 'tr').text).toBe('');
  });

  it('reads a pasted amount in either habit', () => {
    const empty = { text: '', soft: false };
    expect(typeAmount('₺1,240.50', empty, 'tr').text).toBe('1.240,5');
    expect(typeAmount('99.5', { text: '150.000', soft: false }, 'tr').text).toBe('99,5');
    expect(typeAmount('4.50', empty, 'en').text).toBe('4.5');
  });

  it('keeps a sign and leaves words alone', () => {
    expect(typed('-2500', 'tr')).toBe('-2.500');
    expect(typed('+2500', 'tr')).toBe('+2.500');
    expect(typed('3k', 'tr')).toBe('3k');
    expect(typed('2,5 bin', 'tr')).toBe('2,5 bin');
  });
});
