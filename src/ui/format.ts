import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { addDaysIso, daysBetween, fromIso, todayIso } from '@/domain/dates';
import { formatMoney, type MoneyFormat } from '@/domain/money';
import type { Category, IsoDate, Minor, Transaction } from '@/domain/types';
import { useLedgerQuery } from '@/data/queries';
import { LOCALES, type Locale } from '@/i18n';

export function useIntlLocale(): string {
  const { i18n } = useTranslation();
  return LOCALES[(i18n.resolvedLanguage ?? 'en') as Locale]?.intl ?? 'en-US';
}

/** Money in the open ledger's currency and the current language. */
export function useMoney() {
  const locale = useIntlLocale();
  const currency = useLedgerQuery().data?.meta?.currency ?? 'TRY';
  return useCallback(
    (amount: Minor, options: Partial<Omit<MoneyFormat, 'currency' | 'locale'>> = {}) =>
      formatMoney(amount, { currency, locale, ...options }),
    [currency, locale],
  );
}

const capitalize = (text: string, locale: string) =>
  text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);

/** 7.5 → "7,5" in Turkish. */
export const formatNumber = (value: number, locale: string): string =>
  new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value);

// Every date in the app is written here, so one day reads the same on every screen.
const formatters = new Map<string, Intl.DateTimeFormat>();
function write(iso: IsoDate, locale: string, options: Intl.DateTimeFormatOptions): string {
  const key = `${locale} ${JSON.stringify(options)}`;
  const known = formatters.get(key) ?? new Intl.DateTimeFormat(locale, options);
  formatters.set(key, known);
  return capitalize(known.format(fromIso(iso)), locale);
}

/** In December "12 Oca" is clear without a year; a date in another year and half a year away is not. */
const yearOf = (iso: IsoDate, today: IsoDate): Intl.DateTimeFormatOptions =>
  iso.slice(0, 4) !== today.slice(0, 4) && Math.abs(daysBetween(today, iso)) > 183
    ? { year: 'numeric' }
    : {};

/** "Bugün", "Dün", "Yarın", otherwise "4 Aralık Cuma". */
export function formatDay(iso: IsoDate, today: IsoDate, locale: string): string {
  const offset = daysBetween(today, iso);
  if (Math.abs(offset) <= 1) {
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    return capitalize(rtf.format(offset, 'day'), locale);
  }
  return longDate(iso, locale, today);
}

/** "Bugün", "Dün", "Yarın", otherwise the short date: "11 Ara". */
export const nearDate = (iso: IsoDate, today: IsoDate, locale: string): string =>
  Math.abs(daysBetween(today, iso)) <= 1
    ? formatDay(iso, today, locale)
    : shortDate(iso, locale, today);

/** "11 Ara" */
export const shortDate = (iso: IsoDate, locale: string, today: IsoDate = todayIso()): string =>
  write(iso, locale, { day: 'numeric', month: 'short', ...yearOf(iso, today) });

/** "11 Aralık Cuma" */
export const longDate = (iso: IsoDate, locale: string, today: IsoDate = todayIso()): string =>
  write(iso, locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...yearOf(iso, today),
  });

/** "Aralık 2026" */
export const monthTitle = (iso: IsoDate, locale: string): string =>
  write(iso, locale, { month: 'long', year: 'numeric' });

/** "Aralık", or "Ara" */
export const monthName = (iso: IsoDate, locale: string, month: 'long' | 'short' = 'long'): string =>
  write(iso, locale, { month });

/** "Cum" */
export const weekdayName = (iso: IsoDate, locale: string): string =>
  write(iso, locale, { weekday: 'short' });

/** The seven of them from Monday on, for the head of a calendar (30 November 2026 is a Monday). */
export const weekdayNames = (locale: string): string[] =>
  Array.from({ length: 7 }, (_, i) => weekdayName(addDaysIso('2026-11-30', i), locale));

/** Category names: built-in ones follow the language, user ones keep what the user typed. */
export function useCategoryLabel() {
  const { t } = useTranslation();
  const names = t('categories', { returnObjects: true }) as Record<string, string>;
  return useCallback(
    (category: Category | undefined) =>
      category ? (category.name ?? names[category.key ?? ''] ?? category.key ?? '') : '',
    [names],
  );
}

/** What a row is called: the note if there is one, otherwise the category or the transfer route. */
export function useTransactionTitle() {
  const categoryLabel = useCategoryLabel();
  const { data } = useLedgerQuery();
  return useCallback(
    (tx: Pick<Transaction, 'note' | 'kind' | 'categoryId' | 'accountId' | 'toAccountId'>) => {
      if (tx.note) return tx.note;
      if (tx.kind === 'transfer') {
        const name = (id?: string) => data?.accounts.find((a) => a.id === id)?.name ?? '';
        return `${name(tx.accountId)} → ${name(tx.toAccountId)}`;
      }
      return categoryLabel(data?.categories.find((c) => c.id === tx.categoryId));
    },
    [categoryLabel, data],
  );
}
