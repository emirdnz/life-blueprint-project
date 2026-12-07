import { useDroppable } from '@dnd-kit/core';
import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { addDaysIso, fromIso, monthEnd } from '@/domain/dates';
import type { IsoDate } from '@/domain/types';
import { cn } from '@/ui/cn';
import { formatDay, useMoney } from '@/ui/format';
import type { DayTotals } from './MonthCalendar';

/**
 * The month as one thin line of days. A dot says money came in (green) or went out (rose), a ring
 * that it is still to come. Click a day to see only it; drop an entry on a day to move it there.
 */
export function DayStrip({
  month,
  today,
  totals,
  selected,
  onSelect,
  locale,
}: {
  month: IsoDate;
  today: IsoDate;
  totals: ReadonlyMap<IsoDate, DayTotals>;
  selected: IsoDate | null;
  onSelect: (day: IsoDate | null) => void;
  locale: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const weekday = useMemo(() => new Intl.DateTimeFormat(locale, { weekday: 'short' }), [locale]);
  const days: IsoDate[] = [];
  for (let d = month, end = monthEnd(month); d <= end; d = addDaysIso(d, 1)) days.push(d);

  // On a phone the line is wider than the screen: start with today in the middle.
  useEffect(() => {
    const el = box.current;
    const cell = el?.querySelector<HTMLElement>('[data-today]');
    if (!el) return;
    el.scrollLeft = cell ? cell.offsetLeft - el.clientWidth / 2 + cell.clientWidth / 2 : 0;
  }, [month]);

  return (
    <div
      ref={box}
      className="relative flex [scrollbar-width:none] gap-px overflow-x-auto sm:overflow-visible"
    >
      {days.map((day) => (
        <DayCell
          key={day}
          day={day}
          today={today}
          weekday={weekday.format(fromIso(day))}
          totals={totals.get(day)}
          selected={selected === day}
          onSelect={onSelect}
          locale={locale}
        />
      ))}
    </div>
  );
}

function DayCell({
  day,
  today,
  weekday,
  totals,
  selected,
  onSelect,
  locale,
}: {
  day: IsoDate;
  today: IsoDate;
  weekday: string;
  totals: DayTotals | undefined;
  selected: boolean;
  onSelect: (day: IsoDate | null) => void;
  locale: string;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const { setNodeRef, isOver } = useDroppable({ id: `day:${day}` });
  const isToday = day === today;
  const weekend = [0, 6].includes(fromIso(day).getDay());
  const label = [
    formatDay(day, today, locale),
    totals?.in ? `${t('list.in')} ${money(totals.in)}` : '',
    totals?.out ? `${t('list.out')} ${money(totals.out)}` : '',
    totals?.plannedOnly ? t('list.planned') : '',
  ]
    .filter(Boolean)
    .join(', ');
  const dot = (colour: string, ring: string) =>
    cn('size-1.5 rounded-full', totals?.plannedOnly ? `border-[1.5px] ${ring}` : colour);

  return (
    <button
      ref={setNodeRef}
      type="button"
      data-today={isToday || undefined}
      aria-pressed={selected}
      aria-label={label}
      onClick={() => onSelect(selected ? null : day)}
      className={cn(
        'flex h-[3.9rem] w-11 shrink-0 flex-col items-center rounded-xl pt-1.5 transition-colors sm:w-auto sm:min-w-0 sm:flex-1 sm:shrink',
        selected ? 'bg-pen-soft' : 'hover:bg-sunken',
        isOver && 'bg-pen-soft ring-2 ring-pen/50',
      )}
    >
      <span className="text-[0.6875rem] leading-4 text-ink-3 sm:max-xl:hidden">{weekday}</span>
      <span
        className={cn(
          'grid size-6 place-items-center rounded-full text-[0.8125rem] leading-none',
          isToday ? 'bg-pen font-semibold text-pen-ink' : weekend ? 'text-ink-3' : 'text-ink',
        )}
      >
        {Number(day.slice(8))}
      </span>
      <span aria-hidden className="mt-1 flex h-1.5 gap-0.5">
        {totals?.in ? <span className={dot('bg-gain', 'border-gain')} /> : null}
        {totals?.out ? <span className={dot('bg-chart-spend', 'border-chart-spend')} /> : null}
      </span>
    </button>
  );
}
