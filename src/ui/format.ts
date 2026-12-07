import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { daysBetween, fromIso } from '@/domain/dates';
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

/** "Bugün", "Dün", "Yarın", otherwise "Cuma, 4 Aralık" (with the year when it is not this year). */
export function formatDay(iso: IsoDate, today: IsoDate, locale: string): string {
  const offset = daysBetween(today, iso);
  if (Math.abs(offset) <= 1) {
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    return capitalize(rtf.format(offset, 'day'), locale);
  }
  const sameYear = iso.slice(0, 4) === today.slice(0, 4);
  return new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(sameYear ? {} : { year: 'numeric' }),
  }).format(fromIso(iso));
}

/** "Bugün", "Dün", "Yarın", otherwise the short date: "11 Ara". */
export const nearDate = (iso: IsoDate, today: IsoDate, locale: string): string =>
  Math.abs(daysBetween(today, iso)) <= 1 ? formatDay(iso, today, locale) : shortDate(iso, locale);

export const shortDate = (iso: IsoDate, locale: string): string =>
  new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(fromIso(iso));

export const longDate = (iso: IsoDate, locale: string): string =>
  capitalize(
    new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(
      fromIso(iso),
    ),
    locale,
  );

export const monthTitle = (iso: IsoDate, locale: string): string =>
  capitalize(
    new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(fromIso(iso)),
    locale,
  );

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
