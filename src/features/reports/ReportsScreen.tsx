import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { useLedger } from '@/data/queries';
import {
  addDaysIso,
  daysBetween,
  isValidIso,
  monthEnd,
  monthStart,
  todayIso,
} from '@/domain/dates';
import { buildReport, change, periodBounds, shiftPeriod, type Span } from '@/domain/report';
import { previousRange, presetRange, type DateRange, type PeriodPreset } from '@/domain/period';
import type { IsoDate } from '@/domain/types';
import { Amount } from '@/ui/Amount';
import { Button } from '@/ui/Button';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { cn } from '@/ui/cn';
import {
  monthTitle,
  shortDate,
  useCategoryLabel,
  useIntlLocale,
  useMoney,
  useTransactionTitle,
} from '@/ui/format';
import { PeriodPicker } from '@/ui/PeriodPicker';
import { usePhone } from '@/ui/useMediaQuery';
import { ScreenTitle } from '../shell/ScreenTitle';
import { ReportChart } from './ReportChart';

const card = 'rounded-2xl border border-rule bg-surface';
const TOP = 5;
const presets: readonly PeriodPreset[] = [
  'thisMonth',
  'lastMonth',
  'last30',
  'last60',
  'last90',
  'thisYear',
  'last1y',
  'last2y',
  'last3y',
];

/**
 * "How did it go?" for a selected period: in, out, kept and the savings rate against the period
 * before, spending by day or by month, where the money went, and a few plain facts.
 * On a laptop screen the whole report fits without scrolling.
 */
export function ReportsScreen() {
  const { t } = useTranslation();
  const { view } = useLedger();
  const locale = useIntlLocale();
  const money = useMoney();
  const phone = usePhone();
  const categoryLabel = useCategoryLabel();
  const title = useTransactionTitle();
  const [params, setParams] = useSearchParams();
  const today = view?.today ?? todayIso();
  const presetParam = params.get('p');
  const preset = presets.find((item) => item === presetParam);
  const fromParam = params.get('from');
  const toParam = params.get('to');
  const hasRange = Boolean(
    fromParam && toParam && isValidIso(fromParam) && isValidIso(toParam) && fromParam <= toParam,
  );
  const legacySpan: Span = params.get('span') === 'year' ? 'year' : 'month';
  const selection = useMemo(() => {
    if (preset)
      return {
        range: presetRange(preset, today),
        preset,
        legacy: false,
        kind: kindForPreset(preset),
      };
    if (hasRange) {
      const range = { from: fromParam as IsoDate, to: toParam as IsoDate };
      return { range, preset: undefined, legacy: false, kind: kindForRange(range) };
    }
    const kind: Span = legacySpan;
    return {
      range: periodBounds(kind, today),
      preset: undefined,
      legacy: true,
      kind,
    };
  }, [preset, today, hasRange, fromParam, toParam, legacySpan]);
  const span: Span = selection.kind === 'year' ? 'year' : 'month';
  const setSelection = (range: DateRange, nextPreset?: PeriodPreset) => {
    const next = new URLSearchParams(params);
    next.delete('p');
    next.delete('from');
    next.delete('to');
    next.delete('span');
    if (nextPreset) next.set('p', nextPreset);
    else {
      next.set('from', range.from);
      next.set('to', range.to);
    }
    setParams(next, { replace: true });
  };
  const navigate = (step: number) => {
    let range: DateRange;
    if (selection.kind === 'month' || selection.kind === 'year') {
      const anchor = shiftPeriod(selection.kind, selection.range.from, step);
      range = periodBounds(selection.kind, anchor);
    } else if (step < 0) {
      range = previousRange(selection.range.from, selection.range.to);
    } else {
      const from = addDaysIso(selection.range.to, 1);
      range = { from, to: addDaysIso(from, daysBetween(selection.range.from, selection.range.to)) };
    }
    setSelection(range);
  };
  const report = useMemo(
    () =>
      view
        ? buildReport(
            view.accounts,
            view.transactions,
            span,
            selection.range.from,
            view.today,
            selection.legacy ? undefined : selection.range,
          )
        : undefined,
    [view, span, selection],
  );

  if (!view || !report) return null;
  const percent = (v: number) =>
    new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(v);
  const vs = report.previous
    ? t(
        selection.legacy
          ? span === 'month'
            ? report.current
              ? 'report.vsMonthSoFar'
              : 'report.vsMonth'
            : report.current
              ? 'report.vsYearSoFar'
              : 'report.vsYear'
          : 'report.vsRange',
      )
    : undefined;
  const prevOut = report.previous ? report.previous.expense + report.previous.debt : undefined;
  const label = (id: string) =>
    id === 'debt'
      ? t('report.debt')
      : id === 'interest'
        ? t('report.interest')
        : id === 'other'
          ? t('report.other')
          : categoryLabel(view.categoryById.get(id));
  const icon = (id: string) =>
    id === 'debt' || id === 'interest' ? 'debt' : view.categoryById.get(id)?.icon;
  const shown = report.categories.slice(0, TOP);
  const rest = report.categories.slice(TOP);
  const peak = report.peak && report.peak.out > 0 ? report.peak : undefined;
  const rate = report.rate;

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <ScreenTitle screen="reports" tour="reports">
          {t('report.title')}
        </ScreenTitle>
        <div data-tour="period" className="flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('report.prev')}
            onClick={() => navigate(-1)}
          >
            <ChevronLeft />
          </Button>
          <PeriodPicker
            value={selection.range}
            today={view.today}
            preset={selection.preset}
            onSelect={setSelection}
          />
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('report.next')}
            onClick={() => navigate(1)}
          >
            <ChevronRight />
          </Button>
        </div>
      </header>

      <dl data-tour="kpis" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi
          label={t('report.income')}
          delta={change(report.flow.income, report.previous?.income)}
          goodWhen="up"
          vs={vs}
          percent={percent}
        >
          <Amount value={report.flow.income} tone={report.flow.income ? 'gain' : 'plain'} />
        </Kpi>
        <Kpi
          label={t('report.out')}
          delta={change(report.out, prevOut)}
          goodWhen="down"
          vs={vs}
          percent={percent}
          note={
            report.flow.debt ? (
              <span className="amount">
                {t('report.outSplit', {
                  expense: money(report.flow.expense),
                  debt: money(report.flow.debt),
                })}
              </span>
            ) : undefined
          }
        >
          <Amount value={report.out} tone={report.out ? 'spend' : 'plain'} />
        </Kpi>
        <Kpi
          label={t('report.kept')}
          note={
            report.flow.saved > 0 ? (
              <span className="amount">
                {t('report.saved', { amount: money(report.flow.saved) })}
              </span>
            ) : undefined
          }
        >
          <Amount value={report.kept} tone={report.kept < 0 ? 'loss' : 'plain'} />
        </Kpi>
        <Kpi label={t('report.rate')} note={t('report.rateHint')}>
          <span className={cn('amount', rate !== null && rate < 0 && 'text-loss')}>
            {rate === null ? '—' : percent(rate)}
          </span>
          <span aria-hidden className="mt-2 block h-1.5 overflow-hidden rounded-full bg-sunken">
            <span
              className="block h-full rounded-full bg-gain"
              style={{ width: `${Math.max(0, Math.min(1, rate ?? 0)) * 100}%` }}
            />
          </span>
        </Kpi>
      </dl>

      <div className="grid gap-4 lg:grid-cols-12">
        <section
          data-tour="chart"
          aria-labelledby="chart-title"
          className={cn(card, 'min-w-0 p-5 pb-3 lg:col-span-8')}
        >
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <h2 id="chart-title" className="text-[0.9375rem] font-medium">
              {t(span === 'year' ? 'report.chartYear' : 'report.chartMonth')}
            </h2>
            <ul className="flex items-center gap-4 text-[0.8125rem] text-ink-3">
              {span === 'year' && <LegendKey className="bg-gain">{t('report.income')}</LegendKey>}
              <LegendKey className="bg-spend">
                {span === 'year' ? t('report.out') : t('report.spent')}
              </LegendKey>
              {report.plannedOut + report.plannedIn > 0 && (
                <LegendKey className="border-[1.5px] border-spend bg-spend/10">
                  {t('report.planned')}
                </LegendKey>
              )}
            </ul>
          </div>
          <ReportChart report={report} today={view.today} height={phone ? 200 : 216} />
        </section>

        <section
          data-tour="where"
          aria-labelledby="where-title"
          className={cn(card, 'min-w-0 p-5 lg:col-span-4')}
        >
          <h2 id="where-title" className="mb-3 text-[0.9375rem] font-medium">
            {t('report.where')}
          </h2>
          {shown.length ? (
            <ul className="flex flex-col gap-2">
              {shown.map((c) => {
                const part = report.out ? c.amount / report.out : 0;
                const delta = report.previous ? change(c.amount, c.previous) : null;
                return (
                  <li key={c.id} className="flex items-center gap-3">
                    <CategoryIcon icon={icon(c.id)} className="size-7" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2 text-sm">
                        <span className="truncate font-medium">{label(c.id)}</span>
                        <Amount value={c.amount} className="shrink-0 font-medium" />
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <span
                          aria-hidden
                          className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunken"
                        >
                          <span
                            className="block h-full rounded-full bg-pen"
                            style={{ width: `${Math.max(2, part * 100)}%` }}
                          />
                        </span>
                        <span className="amount w-9 shrink-0 text-right text-xs text-ink-3">
                          {percent(part)}
                        </span>
                        {delta !== null && Math.abs(delta) >= 0.05 && (
                          <span
                            className={cn(
                              'amount w-12 shrink-0 text-right text-xs',
                              delta > 0 ? 'text-spend' : 'text-gain',
                            )}
                          >
                            {delta > 0 ? '▲' : '▼'} {percent(Math.min(9.99, Math.abs(delta)))}
                          </span>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
              {rest.length > 0 && (
                <li className="pl-11 text-sm text-ink-3">
                  <Trans
                    i18nKey="report.more"
                    count={rest.length}
                    values={{ amount: money(rest.reduce((s, c) => s + c.amount, 0)) }}
                    components={{ a: <span className="amount" /> }}
                  />
                </li>
              )}
            </ul>
          ) : (
            <p className="text-sm text-ink-3">{t('report.nothing')}</p>
          )}
        </section>
      </div>

      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Fact label={t('report.daily')}>
          <Amount value={report.daily} />
        </Fact>
        <Fact label={t('report.biggest')}>
          {report.biggest ? (
            <>
              <Amount value={report.biggest.amount} />
              <span className="block truncate text-[0.8125rem] font-normal text-ink-3">
                {title(report.biggest)} · {shortDate(report.biggest.date, locale)}
              </span>
            </>
          ) : (
            t('report.none')
          )}
        </Fact>
        <Fact label={t(span === 'year' ? 'report.peakMonth' : 'report.peakDay')}>
          {peak ? (
            <>
              <Amount value={peak.out} />
              <span className="block truncate text-[0.8125rem] font-normal text-ink-3">
                {span === 'year' ? monthTitle(peak.start, locale) : shortDate(peak.start, locale)}
              </span>
            </>
          ) : (
            t('report.none')
          )}
        </Fact>
        {report.current ? (
          <Fact label={t('report.ahead')}>
            <span className="amount text-[0.9375rem]">
              {t('report.aheadValue', {
                out: money(report.plannedOut),
                in: money(report.plannedIn),
              })}
            </span>
          </Fact>
        ) : (
          <Fact label={t('report.savedTotal')}>
            <Amount value={report.flow.saved} />
            <span className="block truncate text-[0.8125rem] font-normal text-ink-3">
              {t('report.entries', { count: report.count })}
            </span>
          </Fact>
        )}
      </dl>
    </div>
  );
}

function Kpi({
  label,
  children,
  delta,
  goodWhen,
  vs,
  note,
  percent,
}: {
  label: string;
  children: ReactNode;
  delta?: number | null;
  goodWhen?: 'up' | 'down';
  vs?: string;
  note?: ReactNode;
  percent?: (v: number) => string;
}) {
  const shownDelta = delta !== undefined && delta !== null && percent && Math.abs(delta) >= 0.005;
  const good = shownDelta && (goodWhen === 'up' ? delta > 0 : delta < 0);
  return (
    <div className={cn(card, 'min-w-0 px-5 py-3.5')}>
      <dt className="text-sm text-ink-3 sm:truncate">{label}</dt>
      <dd className="mt-1 text-[1.45rem] leading-tight font-medium whitespace-nowrap sm:text-[1.6rem]">
        {children}
      </dd>
      {shownDelta ? (
        <p className="mt-1.5 text-[0.8125rem] text-ink-3 sm:truncate">
          <span className={cn('amount font-medium', good ? 'text-gain' : 'text-spend')}>
            {delta > 0 ? '▲' : '▼'} {percent(Math.min(9.99, Math.abs(delta)))}
          </span>{' '}
          {vs}
        </p>
      ) : note ? (
        <p className="mt-1.5 text-[0.8125rem] text-ink-3 sm:truncate">{note}</p>
      ) : null}
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={cn(card, 'min-w-0 px-5 py-3')}>
      <dt className="text-[0.8125rem] text-ink-3 sm:truncate">{label}</dt>
      <dd className="mt-0.5 font-medium">{children}</dd>
    </div>
  );
}

function LegendKey({ className, children }: { className: string; children: ReactNode }) {
  return (
    <li className="flex items-center gap-1.5">
      <span aria-hidden className={cn('size-2.5 rounded-[3px]', className)} />
      {children}
    </li>
  );
}

type PeriodKind = Span | 'range';

function kindForPreset(preset: PeriodPreset): PeriodKind {
  if (preset === 'thisMonth' || preset === 'lastMonth') return 'month';
  if (preset === 'thisYear') return 'year';
  return 'range';
}

function kindForRange(range: DateRange): PeriodKind {
  if (range.from === monthStart(range.from) && range.to === monthEnd(range.from)) return 'month';
  if (
    range.from === `${range.from.slice(0, 4)}-01-01` &&
    range.to === `${range.from.slice(0, 4)}-12-31`
  )
    return 'year';
  return 'range';
}
