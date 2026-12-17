import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLedger, useLedgerActions } from '@/data/queries';
import { addDaysIso, fromIso, monthEnd, monthStart, todayIso } from '@/domain/dates';
import { workTotals } from '@/domain/salary';
import type { DayKind, IsoDate, WorkDay } from '@/domain/types';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { Field, Input } from '@/ui/Field';
import { formatNumber, longDate, shortDate, useIntlLocale, weekdayNames } from '@/ui/format';
import { MonthNav } from '@/ui/MonthNav';
import { Segmented } from '@/ui/Segmented';
import { Sheet } from '@/ui/Sheet';
import { useUndoToast } from '@/ui/useUndoToast';
import { ScreenTitle } from '../shell/ScreenTitle';

const KINDS: readonly DayKind[] = ['work', 'leave', 'sick', 'unpaid', 'holiday'];
const TONE: Record<DayKind, string> = {
  work: 'bg-pen-soft text-pen',
  leave: 'bg-gain-soft text-gain',
  sick: 'bg-warn-soft text-warn',
  unpaid: 'bg-loss-soft text-loss',
  holiday: 'bg-sunken text-ink-2',
};

/** Days of the month, padded so the first row starts on Monday. */
function monthGrid(month: IsoDate): Array<IsoDate | null> {
  const first = monthStart(month);
  const last = monthEnd(month);
  const pad = (fromIso(first).getDay() + 6) % 7;
  const cells: Array<IsoDate | null> = Array.from({ length: pad }, () => null);
  for (let d = first; d <= last; d = addDaysIso(d, 1)) cells.push(d);
  return cells;
}

export function WorkScreen() {
  const { t } = useTranslation();
  const locale = useIntlLocale();
  const { view } = useLedger();
  const actions = useLedgerActions();
  const undoToast = useUndoToast();
  const [month, setMonth] = useState(() => monthStart(view?.today ?? todayIso()));
  const [open, setOpen] = useState<IsoDate | null>(null);
  const byDate = useMemo(() => new Map(view?.workDays.map((d) => [d.date, d])), [view]);
  if (!view) return null;
  const from = monthStart(month);
  const to = monthEnd(month);
  const totals = workTotals(view.workDays, from, to);
  const dailyHours = view.salary?.dailyHours ?? 0;

  const fillWeekdays = async () => {
    const stamp = new Date().toISOString();
    const added: WorkDay[] = [];
    for (let d = from; d <= to && d <= view.today; d = addDaysIso(d, 1)) {
      const dow = fromIso(d).getDay();
      if (dow === 0 || dow === 6 || byDate.has(d)) continue;
      added.push({ date: d, kind: 'work', hours: dailyHours, overtime: 0, updatedAt: stamp });
    }
    if (!added.length) return;
    await actions.patchMeta(({ workDays = [] }) => ({ workDays: [...workDays, ...added] }));
    undoToast(t('work.filled', { count: added.length }), () => {
      // A day changed since then is not one of these any more.
      const mine = new Set(added.map((d) => d.date));
      return actions.patchMeta(({ workDays = [] }) => ({
        workDays: workDays.filter((d) => !(mine.has(d.date) && d.updatedAt === stamp)),
      }));
    });
  };

  return (
    <div className="flex flex-col gap-5 lg:h-[calc(100dvh-3.5rem)] lg:gap-4">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <ScreenTitle screen="work">{t('work.title')}</ScreenTitle>
          <p className="mt-1 text-sm text-ink-3">{t('work.lead')}</p>
        </div>
        <MonthNav month={month} onChange={setMonth} />
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">
          <span className="font-medium">
            {t('work.totals', {
              worked: totals.worked,
              hours: formatNumber(totals.hours, locale),
              overtime: formatNumber(totals.overtime, locale),
            })}
          </span>
          <span className="ml-3 text-ink-3">
            {t('work.offDays', { count: totals.paidOff + totals.unpaid })}
          </span>
        </p>
        <Button disabled={!view.salary} onClick={() => void fillWeekdays()}>
          {t('work.fillWeekdays')}
        </Button>
      </div>
      {!view.salary && <p className="text-sm text-ink-3">{t('work.needSalary')}</p>}

      {/* On a laptop the month fills what is left of the window, five weeks or six. */}
      <div className="flex flex-col rounded-2xl border border-rule bg-surface p-3 sm:p-4 lg:min-h-0 lg:flex-1">
        <div className="grid grid-cols-7 gap-1.5 text-center text-xs text-ink-3">
          {weekdayNames(locale).map((h) => (
            <span key={h} className="py-1">
              {h}
            </span>
          ))}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1.5 lg:min-h-0 lg:flex-1 lg:auto-rows-fr">
          {monthGrid(month).map((date, i) => {
            if (!date) return <span key={`pad-${i}`} />;
            const day = byDate.get(date);
            return (
              <button
                key={date}
                type="button"
                onClick={() => setOpen(date)}
                className={cn(
                  'flex min-h-16 flex-col items-start rounded-xl border border-rule p-1.5 text-left text-xs transition-colors hover:border-pen sm:min-h-20 sm:p-2 lg:min-h-0',
                  date === view.today && 'border-pen',
                )}
              >
                <span className="font-medium">{Number(date.slice(8))}</span>
                {day && (
                  <span className={cn('mt-auto rounded-md px-1.5 py-0.5', TONE[day.kind])}>
                    {day.kind === 'work'
                      ? t('work.dayHours', {
                          hours: formatNumber(day.hours, locale),
                          extra: day.overtime ? ` +${formatNumber(day.overtime, locale)}` : '',
                        })
                      : t(`work.kinds.${day.kind}`)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <Sheet
        open={open !== null}
        onOpenChange={(next) => !next && setOpen(null)}
        title={open ? longDate(open, locale) : ''}
      >
        {open && (
          <DayForm
            key={open}
            date={open}
            day={byDate.get(open)}
            dailyHours={dailyHours}
            onDone={() => setOpen(null)}
          />
        )}
      </Sheet>
    </div>
  );
}

const hoursOf = (raw: string): number => {
  const value = Number(raw.replace(',', '.'));
  return Number.isFinite(value) && value >= 0 ? value : 0;
};

function DayForm({
  date,
  day,
  dailyHours,
  onDone,
}: {
  date: IsoDate;
  day?: WorkDay;
  dailyHours: number;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const actions = useLedgerActions();
  const undoToast = useUndoToast();
  const locale = useIntlLocale();
  const [kind, setKind] = useState<DayKind>(day?.kind ?? 'work');
  const [hours, setHours] = useState(formatNumber(day?.hours ?? dailyHours, locale));
  const [overtime, setOvertime] = useState(formatNumber(day?.overtime ?? 0, locale));
  const [note, setNote] = useState(day?.note ?? '');

  /** This day as given, or empty; the other days stay as they are by then. */
  const put = (next: WorkDay | undefined) =>
    actions.patchMeta(({ workDays = [] }) => ({
      workDays: [...workDays.filter((d) => d.date !== date), ...(next ? [next] : [])],
    }));
  const save = async () => {
    const next: WorkDay = {
      date,
      kind,
      hours: kind === 'work' ? hoursOf(hours) : 0,
      overtime: hoursOf(overtime),
      ...(note.trim() && { note: note.trim() }),
      updatedAt: new Date().toISOString(),
    };
    await put(next);
    undoToast(
      t('work.dayDone', { date: shortDate(date, locale), kind: t(`work.kinds.${kind}`) }),
      () => put(day),
    );
    onDone();
  };
  const clear = async () => {
    await put(undefined);
    undoToast(t('work.cleared', { date: shortDate(date, locale) }), () => put(day));
    onDone();
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <Segmented
        label={t('work.kind')}
        size="sm"
        className="flex-wrap"
        value={kind}
        onChange={setKind}
        options={KINDS.map((value) => ({ value, label: t(`work.kinds.${value}`) }))}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        {kind === 'work' && (
          <Field label={t('work.hours')}>
            {(id) => (
              <Input
                id={id}
                inputMode="decimal"
                value={hours}
                onChange={(e) => setHours(e.target.value)}
              />
            )}
          </Field>
        )}
        <Field label={t('work.overtime')}>
          {(id) => (
            <Input
              id={id}
              inputMode="decimal"
              value={overtime}
              onChange={(e) => setOvertime(e.target.value)}
            />
          )}
        </Field>
      </div>
      <Field label={t('work.note')}>
        {(id) => (
          <Input id={id} value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} />
        )}
      </Field>
      <div className="flex gap-2">
        {day && (
          <Button type="button" variant="danger" onClick={() => void clear()}>
            {t('work.clear')}
          </Button>
        )}
        <Button type="submit" variant="primary" className="ml-auto min-w-32">
          {t('work.save')}
        </Button>
      </div>
    </form>
  );
}
