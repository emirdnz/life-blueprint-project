import { useDroppable } from '@dnd-kit/core';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { addDaysIso, fromIso, monthEnd } from '@/domain/dates';
import type { IsoDate, Minor } from '@/domain/types';
import { cn } from '@/ui/cn';
import { formatDay, useMoney } from '@/ui/format';

export interface DayTotals {
  in: Minor;
  out: Minor;
  /** Every entry of the day is still a plan. */
  plannedOnly: boolean;
  count: number;
}

/** 2024-01-01 was a Monday: the week starts on Monday, as in ISO 8601 and in Turkey. */
const MONDAY = new Date(2024, 0, 1);

/**
 * The month as a calendar: what came in and went out on each day, plans drawn with a dashed edge.
 * Tap a day to see only it; drop an entry on a day to move it there.
 */
export function MonthCalendar({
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
  const weekdays = useMemo(() => {
    const f = new Intl.DateTimeFormat(locale, { weekday: 'short' });
    return Array.from({ length: 7 }, (_, i) => f.format(new Date(MONDAY.getFullYear(), 0, 1 + i)));
  }, [locale]);
  const short = useMemo(() => {
    const compact = (digits: number) =>
      new Intl.NumberFormat(locale, {
        notation: 'compact',
        compactDisplay: locale.startsWith('tr') ? 'long' : 'short',
        maximumFractionDigits: digits,
      });
    const [whole, tenth] = [compact(0), compact(1)];
    // A cell has room for "4,6 bin" or "18 bin", not for "17,5 bin".
    return (amount: Minor) =>
      (amount >= 1_000_000 && amount < 100_000_000 ? whole : tenth).format(amount / 100);
  }, [locale]);

  const days: IsoDate[] = [];
  for (let d = month, end = monthEnd(month); d <= end; d = addDaysIso(d, 1)) days.push(d);
  const lead = (fromIso(month).getDay() + 6) % 7;

  return (
    <div>
      <div aria-hidden className="mb-1 grid grid-cols-7 gap-1 text-center text-xs text-ink-3">
        {weekdays.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: lead }, (_, i) => (
          <span key={`lead-${i}`} />
        ))}
        {days.map((day, i) => (
          <DayCell
            key={day}
            day={day}
            today={today}
            weekend={(lead + i) % 7 >= 5}
            totals={totals.get(day)}
            selected={selected === day}
            onSelect={onSelect}
            short={short}
            locale={locale}
          />
        ))}
      </div>
    </div>
  );
}

function DayCell({
  day,
  today,
  weekend,
  totals,
  selected,
  onSelect,
  short,
  locale,
}: {
  day: IsoDate;
  today: IsoDate;
  weekend: boolean;
  totals: DayTotals | undefined;
  selected: boolean;
  onSelect: (day: IsoDate | null) => void;
  short: (amount: Minor) => string;
  locale: string;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const { setNodeRef, isOver } = useDroppable({ id: `day:${day}` });
  const isToday = day === today;
  const label = [
    formatDay(day, today, locale),
    totals?.in ? `${t('list.in')} ${money(totals.in)}` : '',
    totals?.out ? `${t('list.out')} ${money(totals.out)}` : '',
    totals?.plannedOnly ? t('list.planned') : '',
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <button
      ref={setNodeRef}
      type="button"
      aria-pressed={selected}
      aria-label={label}
      onClick={() => onSelect(selected ? null : day)}
      className={cn(
        'flex h-[3.7rem] min-w-0 flex-col rounded-xl border px-1 pt-1.5 pb-1 text-left transition-colors sm:h-16',
        totals?.plannedOnly ? 'border-dashed border-ink-3/40' : 'border-transparent',
        selected ? 'border-pen bg-pen-soft' : 'hover:bg-sunken',
        isOver && 'border-pen bg-pen-soft ring-2 ring-pen/40',
      )}
    >
      <span
        className={cn(
          'grid size-6 shrink-0 place-items-center rounded-full text-[0.8125rem] leading-none',
          isToday ? 'bg-pen font-semibold text-pen-ink' : weekend ? 'text-ink-3' : 'text-ink-2',
        )}
      >
        {Number(day.slice(8))}
      </span>
      {/* On a phone a cell is too narrow for amounts: a dot says money came in or went out; the
          day's list below (and the cell's label) give the figures. */}
      {totals?.in || totals?.out ? (
        <span
          aria-hidden
          className={cn(
            'mt-auto flex w-full justify-end gap-1 pb-1 sm:hidden',
            totals.plannedOnly && 'opacity-60',
          )}
        >
          {totals.in ? <span className="size-1.5 rounded-full bg-gain" /> : null}
          {totals.out ? <span className="size-1.5 rounded-full bg-chart-spend" /> : null}
        </span>
      ) : null}
      <span
        className={cn(
          'amount mt-auto flex w-full flex-col items-end text-[0.6875rem] leading-[1.15rem] whitespace-nowrap max-sm:hidden',
          totals?.plannedOnly && 'opacity-75',
        )}
      >
        {totals?.in ? (
          <span className="max-w-full truncate text-gain">+{short(totals.in)}</span>
        ) : null}
        {totals?.out ? (
          <span className="max-w-full truncate text-spend">−{short(totals.out)}</span>
        ) : null}
      </span>
    </button>
  );
}
