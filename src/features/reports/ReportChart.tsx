import { useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { fromIso } from '@/domain/dates';
import type { Bucket, Report } from '@/domain/report';
import type { IsoDate } from '@/domain/types';
import { cn } from '@/ui/cn';
import { formatDay, monthTitle, useIntlLocale, useMoney } from '@/ui/format';
import { useElementWidth } from '@/ui/useElementWidth';

const PAD = { top: 26, bottom: 24 };

function niceTicks(max: number): number[] {
  const raw = max / 3;
  const pow = 10 ** Math.floor(Math.log10(raw || 1));
  const n = raw / pow;
  const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * pow;
  const ticks: number[] = [];
  for (let v = 0; v <= max + step * 0.999; v += step) ticks.push(Math.round(v));
  return ticks;
}

/** A bar with rounded data end, anchored square on the baseline. */
function bar(x: number, y: number, w: number, h: number): string {
  if (h <= 0 || w <= 0) return '';
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

/**
 * Month: what was spent each day, with what is still planned drawn as an outline on top.
 * Year: money in and money out side by side for every month. Hover, tap or arrow keys show a day's
 * or a month's numbers; the busiest bar is named on the chart.
 */
export function ReportChart({
  report,
  today,
  height = 260,
}: {
  report: Report;
  today: IsoDate;
  height?: number;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const locale = useIntlLocale();
  const box = useRef<HTMLDivElement>(null);
  const width = useElementWidth(box);
  const [active, setActive] = useState<number | null>(null);
  const year = report.span === 'year';
  const buckets = report.buckets;
  const n = buckets.length;

  const top = Math.max(
    1,
    ...buckets.flatMap((b) =>
      year ? [b.income + b.plannedIn, b.out + b.plannedOut] : [b.out + b.plannedOut],
    ),
  );
  const ticks = niceTicks(top);
  const max = ticks.at(-1) ?? top;
  const gutter = Math.max(...ticks.map((v) => money(v, { compact: true }).length)) * 6.6 + 10;
  const plotW = Math.max(0, width - gutter);
  const floor = height - PAD.bottom;
  const y = (v: number) => PAD.top + (1 - v / max) * (floor - PAD.top);
  const colW = plotW / n;
  const groupW = Math.max(2, Math.min(colW - (year ? 10 : 3), year ? 40 : 16));
  const barW = year ? (groupW - 2) / 2 : groupW;
  const left = (i: number) => gutter + i * colW + (colW - groupW) / 2;

  const peak = buckets.reduce((m, b, i) => (b.out > (buckets[m]?.out ?? 0) ? i : m), 0);
  const label = (b: Bucket) =>
    year ? monthTitle(b.start, locale) : formatDay(b.start, today, locale);
  const xLabel = (b: Bucket, i: number) =>
    year
      ? new Intl.DateTimeFormat(locale, { month: 'short' }).format(fromIso(b.start))
      : i === 0 || (i + 1) % 7 === 1
        ? String(fromIso(b.start).getDate())
        : '';

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };
    if (e.key === 'Escape') return setActive(null);
    if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      return setActive(e.key === 'Home' ? 0 : n - 1);
    }
    const d = step[e.key];
    if (d === undefined) return;
    e.preventDefault();
    setActive((i) => Math.max(0, Math.min(n - 1, (i ?? (d > 0 ? -1 : n)) + d)));
  };

  const point = active !== null ? buckets[active] : undefined;
  const tipW = 220;
  const tipX =
    active === null
      ? 0
      : left(active) + groupW + 10 + tipW <= width
        ? left(active) + groupW + 10
        : Math.max(0, left(active) - 10 - tipW);
  const peakBucket = buckets[peak];
  const peakText = peakBucket && peakBucket.out > 0 ? money(peakBucket.out) : '';
  const peakX = left(peak) + (year ? barW + 2 + barW / 2 : barW / 2);
  const peakAnchor =
    peakX - peakText.length * 3.4 < gutter
      ? 'start'
      : peakX + peakText.length * 3.4 > width
        ? 'end'
        : 'middle';

  return (
    <div
      ref={box}
      role="group"
      tabIndex={0}
      aria-label={t(year ? 'report.chartYear' : 'report.chartMonth')}
      className="relative touch-pan-y rounded-xl outline-none select-none focus-visible:ring-3 focus-visible:ring-pen-soft"
      style={{ height }}
      onKeyDown={onKeyDown}
      onPointerLeave={(e) => {
        if (e.pointerType !== 'touch') setActive(null);
      }}
      onBlur={() => setActive(null)}
    >
      {width > 0 && (
        <svg width={width} height={height} aria-hidden className="block overflow-visible">
          {ticks.map((v) => {
            const ty = Math.round(y(v)) + 0.5;
            return (
              <g key={v}>
                <line x1={gutter} x2={width} y1={ty} y2={ty} className="stroke-rule" />
                <text
                  x={gutter - 8}
                  y={ty + 4}
                  textAnchor="end"
                  className="amount fill-ink-3 text-[11px]"
                >
                  {money(v, { compact: true })}
                </text>
              </g>
            );
          })}

          {active !== null && (
            <rect
              x={gutter + active * colW}
              y={PAD.top - 8}
              width={colW}
              height={floor - PAD.top + 8}
              rx={6}
              className="fill-ink/[0.04]"
            />
          )}

          {buckets.map((b, i) => {
            const x = left(i);
            const series: Array<{
              done: number;
              planned: number;
              tone: 'gain' | 'spend';
              dx: number;
            }> = year
              ? [
                  { done: b.income, planned: b.plannedIn, tone: 'gain', dx: 0 },
                  { done: b.out, planned: b.plannedOut, tone: 'spend', dx: barW + 2 },
                ]
              : [{ done: b.out, planned: b.plannedOut, tone: 'spend', dx: 0 }];
            return (
              <g key={b.start}>
                {series.map((s) => {
                  const doneTop = y(s.done);
                  const plannedTop = y(s.done + s.planned);
                  return (
                    <g key={s.tone}>
                      <path
                        d={bar(x + s.dx, doneTop, barW, floor - doneTop)}
                        className={s.tone === 'gain' ? 'fill-gain' : 'fill-spend'}
                      />
                      {s.planned > 0 && (
                        <path
                          d={bar(
                            x + s.dx + 0.75,
                            plannedTop + 0.75,
                            barW - 1.5,
                            doneTop - plannedTop - (s.done > 0 ? 2 : 0) - 0.75,
                          )}
                          className={
                            s.tone === 'gain'
                              ? 'fill-gain/10 stroke-gain'
                              : 'fill-spend/10 stroke-spend'
                          }
                          strokeWidth={1.5}
                        />
                      )}
                    </g>
                  );
                })}
                <text
                  x={gutter + i * colW + colW / 2}
                  y={height - 6}
                  textAnchor="middle"
                  className={cn(
                    'text-[11px]',
                    b.start === today ? 'fill-pen font-medium' : 'fill-ink-3',
                  )}
                >
                  {xLabel(b, i)}
                </text>
                <rect
                  x={gutter + i * colW}
                  y={0}
                  width={colW}
                  height={floor}
                  fill="transparent"
                  onPointerEnter={() => setActive(i)}
                  onPointerDown={() => setActive(i)}
                />
              </g>
            );
          })}

          {peakText && (
            <text
              x={peakX}
              y={y(peakBucket!.out + peakBucket!.plannedOut) - 8}
              textAnchor={peakAnchor}
              className="amount fill-ink-2 stroke-surface text-[12px] font-medium"
              strokeWidth={4}
              strokeLinejoin="round"
              style={{ paintOrder: 'stroke' }}
            >
              {peakText}
            </text>
          )}
        </svg>
      )}

      {point && (
        <div
          className="pointer-events-none absolute top-0 z-10 rounded-xl border border-rule bg-surface px-3.5 py-3 text-sm shadow-lift"
          style={{ left: tipX, width: tipW }}
        >
          <p className="font-medium text-ink">{label(point)}</p>
          {year && <Line tone="gain" label={t('report.income')} value={money(point.income)} />}
          <Line
            tone="spend"
            label={year ? t('report.out') : t('report.spent')}
            value={money(point.out)}
          />
          {point.plannedOut + point.plannedIn > 0 && (
            <Line
              tone="planned"
              label={t('report.planned')}
              value={money(year ? point.plannedIn - point.plannedOut : -point.plannedOut, {
                signDisplay: 'exceptZero',
              })}
            />
          )}
          {year && point.income + point.out > 0 && (
            <Line tone="plain" label={t('report.kept')} value={money(point.income - point.out)} />
          )}
        </div>
      )}

      <p className="sr-only" aria-live="polite">
        {point
          ? `${label(point)}: ${t('report.spent')} ${money(point.out)}${year ? `, ${t('report.income')} ${money(point.income)}` : ''}`
          : ''}
      </p>
      <div className="sr-only">
        <table>
          <caption>{t(year ? 'report.chartYear' : 'report.chartMonth')}</caption>
          <thead>
            <tr>
              <th scope="col">{year ? t('report.month') : t('tx.date')}</th>
              {year && <th scope="col">{t('report.income')}</th>}
              <th scope="col">{t('report.out')}</th>
              <th scope="col">{t('report.planned')}</th>
            </tr>
          </thead>
          <tbody>
            {buckets
              .filter((b) => b.income + b.out + b.plannedIn + b.plannedOut > 0)
              .map((b) => (
                <tr key={b.start}>
                  <td>{label(b)}</td>
                  {year && <td>{money(b.income)}</td>}
                  <td>{money(b.out)}</td>
                  <td>{money(b.plannedOut)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Line({
  tone,
  label,
  value,
}: {
  tone: 'gain' | 'spend' | 'planned' | 'plain';
  label: string;
  value: string;
}) {
  return (
    <p className="mt-1.5 flex items-center gap-2 text-ink-2">
      <span
        aria-hidden
        className={cn(
          'size-2.5 shrink-0 rounded-[3px]',
          tone === 'gain'
            ? 'bg-gain'
            : tone === 'spend'
              ? 'bg-spend'
              : tone === 'planned'
                ? 'border-[1.5px] border-spend bg-spend/10'
                : 'bg-transparent',
        )}
      />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="amount font-medium text-ink">{value}</span>
    </p>
  );
}
