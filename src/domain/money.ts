import type { Minor } from './types';

const formatters = new Map<string, Intl.NumberFormat>();

export interface MoneyFormat {
  currency: string;
  locale: string;
  /** `always` shows a + on gains; `auto` shows only the minus. */
  signDisplay?: 'auto' | 'always' | 'exceptZero' | 'never';
  /** ₺12,5 bin / $12.5K — for tight places such as chart labels. */
  compact?: boolean;
}

function formatter({ currency, locale, signDisplay = 'auto', compact = false }: MoneyFormat) {
  const key = `${locale}|${currency}|${signDisplay}|${compact}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      signDisplay,
      notation: compact ? 'compact' : 'standard',
      minimumFractionDigits: compact ? 0 : 2,
      maximumFractionDigits: compact ? 1 : 2,
      trailingZeroDisplay: 'stripIfInteger',
    });
    formatters.set(key, f);
  }
  return f;
}

/** Formats minor units with the locale's own rules and a true minus sign (−). */
export function formatMoney(amount: Minor, options: MoneyFormat): string {
  if (options.compact && options.locale.startsWith('tr')) return compactInWords(amount, options);
  return formatter(options)
    .format(amount / 100)
    .replace(/-/g, '−');
}

/** Turkish short amounts read as words — ₺75 bin, ₺1,5 milyon — since "B" and "Mn" look English. */
function compactInWords(
  amount: Minor,
  { currency, locale, signDisplay = 'auto' }: MoneyFormat,
): string {
  const key = `${locale}|words`;
  let words = formatters.get(key);
  if (!words) {
    words = new Intl.NumberFormat(locale, {
      notation: 'compact',
      compactDisplay: 'long',
      maximumFractionDigits: 1,
    });
    formatters.set(key, words);
  }
  const value = amount / 100;
  const plus = signDisplay === 'always' || (signDisplay === 'exceptZero' && value !== 0);
  const sign = signDisplay === 'never' ? '' : value < 0 ? '−' : plus ? '+' : '';
  return `${sign}${currencySymbol(currency, locale)}${words.format(Math.abs(value))}`;
}

const symbols = new Map<string, string>();

export function currencySymbol(currency: string, locale: string): string {
  const key = `${locale}|${currency}`;
  let symbol = symbols.get(key);
  if (symbol === undefined) {
    symbol =
      new Intl.NumberFormat(locale, { style: 'currency', currency })
        .formatToParts(0)
        .find((p) => p.type === 'currency')?.value ?? currency;
    symbols.set(key, symbol);
  }
  return symbol;
}

const CURRENCY_WORDS = /(₺|\$|€|£|tl|try|usd|eur|gbp)/g;
const MULTIPLIERS: ReadonlyArray<readonly [RegExp, number]> = [
  [/(milyon|million|mn|m)$/, 1_000_000],
  [/(bin|k)$/, 1_000],
];

/**
 * Reads an amount the way people type it, in Turkish or English habits:
 * `350` · `1.250` · `1.250,50` · `1,250.50` · `4.50` · `2,5 bin` · `3k` · `₺120` · `-80`.
 * A single separator followed by exactly three digits is a thousands separator.
 * Returns minor units, or null when the text is not an amount.
 */
export function parseAmount(raw: string): Minor | null {
  let s = raw.trim().toLocaleLowerCase('tr-TR').replace(/\s+/g, '').replace(CURRENCY_WORDS, '');
  let multiplier = 1;
  for (const [pattern, value] of MULTIPLIERS) {
    if (pattern.test(s)) {
      s = s.replace(pattern, '');
      multiplier = value;
      break;
    }
  }
  let sign = 1;
  if (s.startsWith('-') || s.startsWith('−')) {
    sign = -1;
    s = s.slice(1);
  } else if (s.startsWith('+')) {
    s = s.slice(1);
  }
  if (!/^\d[\d.,]*$/.test(s)) return null;

  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  let whole = s;
  let fraction = '';
  if (lastDot >= 0 && lastComma >= 0) {
    const at = Math.max(lastDot, lastComma);
    whole = s.slice(0, at);
    fraction = s.slice(at + 1);
  } else if (lastDot >= 0 || lastComma >= 0) {
    const parts = s.split(lastDot >= 0 ? '.' : ',');
    const tail = parts.at(-1) ?? '';
    if (tail.length !== 3) {
      if (parts.length > 2) return null;
      whole = parts[0] ?? '';
      fraction = tail;
    }
  }
  whole = whole.replace(/[.,]/g, '');
  if (!/^\d+$/.test(whole)) return null;
  if (fraction && !/^\d{1,2}$/.test(fraction)) return null;

  const minor = (Number(whole) * 100 + Number(fraction.padEnd(2, '0') || '0')) * multiplier;
  if (!Number.isSafeInteger(minor)) return null;
  return sign * minor;
}

/** Plain text for an input field: 1240,5 (tr) or 1240.5 (en), no grouping. */
export function amountToInput(amount: Minor, locale: string): string {
  const value = (amount / 100)
    .toFixed(2)
    .replace(/\.00$/, '')
    .replace(/(\.\d)0$/, '$1');
  return locale.startsWith('tr') ? value.replace('.', ',') : value;
}
