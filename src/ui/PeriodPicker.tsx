import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fromIso, monthEnd, monthStart } from '@/domain/dates';
import { presetRange, type DateRange, type PeriodPreset } from '@/domain/period';
import type { IsoDate } from '@/domain/types';
import { Button } from './Button';
import { Field, Input } from './Field';
import { Sheet } from './Sheet';
import { monthTitle, useIntlLocale } from './format';

const presets = [
  { value: 'thisMonth', label: 'period.presets.thisMonth' },
  { value: 'lastMonth', label: 'period.presets.lastMonth' },
  { value: 'last30', label: 'period.presets.last30' },
  { value: 'last60', label: 'period.presets.last60' },
  { value: 'last90', label: 'period.presets.last90' },
  { value: 'thisYear', label: 'period.presets.thisYear' },
  { value: 'last1y', label: 'period.presets.last1y' },
  { value: 'last2y', label: 'period.presets.last2y' },
  { value: 'last3y', label: 'period.presets.last3y' },
] as const satisfies readonly { value: PeriodPreset; label: `period.presets.${PeriodPreset}` }[];

export function PeriodPicker({
  value,
  today,
  onSelect,
  preset,
  mode = 'range',
  className,
}: {
  value: DateRange;
  today: IsoDate;
  onSelect: (range: DateRange, preset?: PeriodPreset) => void;
  preset?: PeriodPreset;
  mode?: 'range' | 'month';
  className?: string;
}) {
  const { t } = useTranslation();
  const locale = useIntlLocale();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(() => Number(value.from.slice(0, 4)));
  const [customFrom, setCustomFrom] = useState(value.from);
  const [customTo, setCustomTo] = useState(value.to);
  const yearTitle = t('period.goto');
  const label =
    mode === 'month'
      ? monthTitle(value.from, locale)
      : preset
        ? t(`period.presets.${preset}`)
        : periodLabel(value, locale);
  const validCustom = Boolean(customFrom && customTo && customFrom <= customTo);
  const activeMonth = monthStart(value.from);

  const setDialogOpen = (next: boolean) => {
    if (next) {
      setYear(Number(value.from.slice(0, 4)));
      setCustomFrom(value.from);
      setCustomTo(value.to);
    }
    setOpen(next);
  };
  const chooseMonth = (month: number) => {
    const from = monthStart(`${year}-${String(month + 1).padStart(2, '0')}-01` as IsoDate);
    onSelect({ from, to: monthEnd(from) });
    setOpen(false);
  };
  const choosePreset = (next: PeriodPreset) => {
    onSelect(valueForPreset(next, today), next);
    setOpen(false);
  };
  const applyCustom = () => {
    if (!validCustom) return;
    onSelect({ from: customFrom as IsoDate, to: customTo as IsoDate });
    setOpen(false);
  };

  return (
    <>
      <Button
        variant={mode === 'month' ? 'ghost' : 'secondary'}
        className={className}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setDialogOpen(true)}
      >
        {label}
        {mode === 'month' ? (
          <ChevronDown aria-hidden className="size-4 text-ink-3" />
        ) : (
          <CalendarDays aria-hidden className="size-4 text-ink-3" />
        )}
      </Button>
      <Sheet
        open={open}
        onOpenChange={setDialogOpen}
        title={mode === 'month' ? yearTitle : t('period.title')}
        wide
      >
        <div className={mode === 'month' ? '' : 'grid gap-6 sm:grid-cols-2'}>
          {mode === 'range' && (
            <section aria-labelledby={`${id}-quick`}>
              <h3 id={`${id}-quick`} className="mb-3 text-sm font-medium text-ink-2">
                {t('period.quick')}
              </h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {presets.map((item) => (
                  <Button
                    key={item.value}
                    variant="secondary"
                    size="sm"
                    className="justify-center whitespace-nowrap"
                    aria-pressed={preset === item.value}
                    onClick={() => choosePreset(item.value)}
                  >
                    {t(item.label)}
                  </Button>
                ))}
              </div>
            </section>
          )}

          <section aria-labelledby={`${id}-month`}>
            <h3 id={`${id}-month`} className="mb-3 text-sm font-medium text-ink-2">
              {yearTitle}
            </h3>
            <div className="mb-3 flex items-center justify-center gap-3">
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('period.previousYear', { year: year - 1 })}
                onClick={() => setYear((current) => current - 1)}
              >
                <ChevronLeft aria-hidden />
              </Button>
              <span className="min-w-16 text-center font-medium" aria-live="polite">
                {year}
              </span>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('period.nextYear', { year: year + 1 })}
                onClick={() => setYear((current) => current + 1)}
              >
                <ChevronRight aria-hidden />
              </Button>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {Array.from({ length: 12 }, (_, month) => {
                const iso = `${year}-${String(month + 1).padStart(2, '0')}-01` as IsoDate;
                const monthName = new Intl.DateTimeFormat(locale, { month: 'long' }).format(
                  fromIso(iso),
                );
                const name = monthName.charAt(0).toLocaleUpperCase(locale) + monthName.slice(1);
                const selected = activeMonth === monthStart(iso);
                return (
                  <Button
                    key={month}
                    variant={selected ? 'primary' : 'secondary'}
                    size="sm"
                    className="justify-center capitalize"
                    aria-pressed={selected}
                    onClick={() => chooseMonth(month)}
                  >
                    {name}
                  </Button>
                );
              })}
            </div>
          </section>

          {mode === 'range' && (
            <section aria-labelledby={`${id}-custom`} className="sm:col-span-2">
              <h3 id={`${id}-custom`} className="mb-3 text-sm font-medium text-ink-2">
                {t('period.custom')}
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t('period.start')}>
                  {(fieldId) => (
                    <Input
                      id={fieldId}
                      type="date"
                      max={customTo || undefined}
                      value={customFrom}
                      onChange={(event) => setCustomFrom(event.target.value)}
                    />
                  )}
                </Field>
                <Field label={t('period.end')}>
                  {(fieldId) => (
                    <Input
                      id={fieldId}
                      type="date"
                      min={customFrom || undefined}
                      value={customTo}
                      onChange={(event) => setCustomTo(event.target.value)}
                    />
                  )}
                </Field>
              </div>
              <div className="mt-4 flex justify-end">
                <Button variant="primary" disabled={!validCustom} onClick={applyCustom}>
                  {t('period.apply')}
                </Button>
              </div>
            </section>
          )}
        </div>
      </Sheet>
    </>
  );
}

function valueForPreset(preset: PeriodPreset, today: IsoDate): DateRange {
  // Keep all preset arithmetic in the domain layer shared with report calculations.
  return presetRange(preset, today);
}

function periodLabel(range: DateRange, locale: string): string {
  if (range.from === monthStart(range.from) && range.to === monthEnd(range.from))
    return monthTitle(range.from, locale);
  if (range.from === `${range.from.slice(0, 4)}-01-01` && range.to === `${range.from.slice(0, 4)}-12-31`)
    return range.from.slice(0, 4);

  const startHasYear = range.from.slice(0, 4) !== range.to.slice(0, 4);
  const start = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    ...(startHasYear ? { year: 'numeric' } : {}),
  }).format(fromIso(range.from));
  const end = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(
    fromIso(range.to),
  );
  return `${start} – ${end}`;
}
