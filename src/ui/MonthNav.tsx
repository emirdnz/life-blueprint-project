import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { addMonthsIso, monthEnd, monthStart, todayIso } from '@/domain/dates';
import type { IsoDate } from '@/domain/types';
import { Button } from './Button';
import { PeriodPicker } from './PeriodPicker';

/** The month a screen shows: a step back and forward, or any month picked from its name. */
export function MonthNav({
  month,
  onChange,
}: {
  month: IsoDate;
  onChange: (month: IsoDate) => void;
}) {
  const { t } = useTranslation();
  const today = todayIso();
  const from = monthStart(month);
  const step = (by: number) => onChange(monthStart(addMonthsIso(month, by)));
  return (
    <div className="flex items-center gap-1">
      {from !== monthStart(today) && (
        <Button variant="ghost" size="sm" onClick={() => onChange(monthStart(today))}>
          {t('list.thisMonth')}
        </Button>
      )}
      <Button variant="ghost" size="icon" aria-label={t('list.prevMonth')} onClick={() => step(-1)}>
        <ChevronLeft />
      </Button>
      <PeriodPicker
        mode="month"
        value={{ from, to: monthEnd(month) }}
        today={today}
        className="min-w-32 px-2 text-[0.9375rem] font-medium"
        onSelect={(range) => onChange(monthStart(range.from))}
      />
      <Button variant="ghost" size="icon" aria-label={t('list.nextMonth')} onClick={() => step(1)}>
        <ChevronRight />
      </Button>
    </div>
  );
}
