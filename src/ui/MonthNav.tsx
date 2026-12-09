import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { addMonthsIso, monthStart } from '@/domain/dates';
import type { IsoDate } from '@/domain/types';
import { monthTitle, useIntlLocale } from './format';

/** The month a screen shows, with a step back and forward. */
export function MonthNav({
  month,
  onChange,
}: {
  month: IsoDate;
  onChange: (month: IsoDate) => void;
}) {
  const { t } = useTranslation();
  const locale = useIntlLocale();
  const step = (by: number) => onChange(monthStart(addMonthsIso(month, by)));
  const button =
    'grid size-9 place-items-center rounded-xl text-ink-2 transition-colors hover:bg-sunken hover:text-ink';
  return (
    <div className="flex items-center gap-1">
      <button type="button" aria-label={t('work.prev')} className={button} onClick={() => step(-1)}>
        <ChevronLeft className="size-5" />
      </button>
      <span className="min-w-32 text-center font-medium">{monthTitle(month, locale)}</span>
      <button type="button" aria-label={t('work.next')} className={button} onClick={() => step(1)}>
        <ChevronRight className="size-5" />
      </button>
    </div>
  );
}
