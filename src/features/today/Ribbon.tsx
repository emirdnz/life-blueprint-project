import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { useTranslation } from 'react-i18next';
import { signedAmount } from '@/domain/balances';
import type { ProjectionPoint } from '@/domain/forecast';
import type { IsoDate, Transaction } from '@/domain/types';
import { cn } from '@/ui/cn';
import { formatDay, shortDate, useIntlLocale, useMoney, useTransactionTitle } from '@/ui/format';
import { RibbonDrops } from './RibbonDrops';

const PAD = { top: 26, bottom: 26, left: 6, right: 6 };

type MarkKind = 'in' | 'out' | 'move';
interface Mark {
  i: number;
  kind: MarkKind;
  lead: Transaction;
}
interface Label {
  text: string;
  x: number;
  y: number;
  anchor: 'start' | 'middle' | 'end';
  box: [number, number, number, number];
}

function niceStep(span: number, count: number): number {
  const raw = span / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * pow;
}

/** Round axis values around the data; zero stays in view whenever the line comes near it. */
function scaleFor(values: number[]) {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const spread = hi - lo || Math.max(Math.abs(hi) * 0.2, 100000);
  const low = lo <= 0 || lo < hi * 0.35 ? Math.min(0, lo) : lo - spread * 0.3;
  const high = hi + spread * 0.12;
  const step = niceStep(high - low, 3);
  const min = Math.floor(low / step) * step;
  const max = Math.ceil(high / step) * step;
  const ticks: number[] = [];
  for (let v = min; v <= max + step / 2; v += step) ticks.push(Math.round(v));
  return { ticks, min, max };
}

const overlaps = (a: Label['box'], b: Label['box']) =>
  a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/**
 * The next 30 days of spendable money, if every plan happens: a calm line on a hairline grid,
 * a dot where money moves (green in, rose out), the two moves that matter named on the chart,
 * and a crosshair readout for the rest — by pointer, touch or arrow keys.
 */
export function Ribbon({
  points,
  today,
  height = 220,
}: {
  points: ProjectionPoint[];
  today: IsoDate;
  height?: number;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const locale = useIntlLocale();
  const title = useTransactionTitle();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(entry.contentRect.width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // On touch screens the readout stays until you tap somewhere else.
  useEffect(() => {
    if (active === null) return;
    const close = (e: globalThis.PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setActive(null);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [active]);

  const n = points.length;
  const floor = height - PAD.bottom;
  const narrow = width < 520;

  const chart = useMemo(() => {
    const values = points.map((p) => p.balance);
    const { ticks, min, max } = scaleFor(values);
    const x = (i: number) =>
      PAD.left + (i / Math.max(1, n - 1)) * (Math.max(width, 1) - PAD.left - PAD.right);
    const y = (v: number) => PAD.top + (1 - (v - min) / (max - min || 1)) * (floor - PAD.top);
    // Money moves on a day, so the line holds level and eases into each change.
    let line = `M${x(0)},${y(values[0] ?? 0)}`;
    for (let i = 1; i < n; i += 1) {
      const [x0, x1, y0, y1] = [x(i - 1), x(i), y(values[i - 1]!), y(values[i]!)];
      line +=
        y0 === y1 ? `L${x1},${y1}` : `C${(x0 + x1) / 2},${y0} ${(x0 + x1) / 2},${y1} ${x1},${y1}`;
    }
    const area = `${line}L${x(n - 1)},${floor}L${x(0)},${floor}Z`;
    const marks: Mark[] = points.flatMap((p, i) => {
      if (!p.events.length) return [];
      const flow =
        i > 0
          ? p.balance - points[i - 1]!.balance
          : p.events.reduce((s, e) => s + (e.kind === 'transfer' ? 0 : signedAmount(e)), 0);
      const lead = [...p.events].sort((a, b) => b.amount - a.amount)[0]!;
      return [{ i, lead, kind: flow > 0 ? 'in' : flow < 0 ? 'out' : 'move' }];
    });
    return { values, ticks, min, max, x, y, line, area, marks };
  }, [points, width, floor, n]);

  // Name the biggest money in and the biggest money out on the chart; the rest lives in the readout.
  const labels = useMemo(() => {
    if (!width) return [];
    const charW = 6.7;
    const obstacles: Label['box'][] = chart.ticks.map((v) => {
      const ty = chart.y(v);
      return [0, ty - 16, PAD.left + money(v, { compact: true }).length * 6.4 + 4, ty - 1];
    });
    const placed: Label[] = [];
    const flowOf = (m: Mark) => (m.i > 0 ? chart.values[m.i]! - chart.values[m.i - 1]! : 0);
    const topIn = chart.marks
      .filter((m) => m.kind === 'in')
      .sort((a, b) => flowOf(b) - flowOf(a))[0];
    const topOut = chart.marks
      .filter((m) => m.kind === 'out')
      .sort((a, b) => flowOf(a) - flowOf(b))[0];
    for (const m of [topIn, topOut]) {
      if (!m) continue;
      const amount = m.kind === 'out' ? -m.lead.amount : m.lead.amount;
      const text = `${title(m.lead)} ${money(amount, { signDisplay: 'exceptZero' })}`;
      const w = text.length * charW;
      const mx = chart.x(m.i);
      const my = chart.y(chart.values[m.i]!);
      const anchor: Label['anchor'] =
        mx - w / 2 < 2 ? 'start' : mx + w / 2 > width - 2 ? 'end' : 'middle';
      const left = anchor === 'start' ? mx - 4 : anchor === 'end' ? mx + 4 - w : mx - w / 2;
      const tx = anchor === 'start' ? mx - 4 : anchor === 'end' ? mx + 4 : mx;
      const above = my - 12;
      const below = my + 21;
      // Beside the point before crossing to its other side, where the line would run through it.
      const tries =
        m.kind === 'in'
          ? [
              [above, 0],
              [above, 14],
              [below, 0],
            ]
          : [
              [below, 0],
              [above, 0],
            ];
      for (const [ty = 0, shift = 0] of tries) {
        if (ty < 12 || ty > floor - 6 || left + shift + w > width) continue;
        const candidate: Label = {
          text,
          x: tx + shift,
          y: ty,
          anchor,
          box: [left + shift, ty - 12, left + shift + w, ty + 4],
        };
        if ([...obstacles, ...placed.map((l) => l.box)].some((b) => overlaps(b, candidate.box)))
          continue;
        placed.push(candidate);
        break;
      }
    }
    return placed;
  }, [chart, width, floor, money, title]);

  const ticksX = useMemo(() => {
    const step = narrow ? 10 : 7;
    const at: number[] = [];
    for (let i = 0; i < n; i += step) at.push(i);
    return at;
  }, [n, narrow]);

  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect || n < 2) return;
    const ratio = (e.clientX - rect.left - PAD.left) / (rect.width - PAD.left - PAD.right);
    setActive(Math.max(0, Math.min(n - 1, Math.round(ratio * (n - 1)))));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, (i: number) => number> = {
      ArrowRight: (i) => i + 1,
      ArrowLeft: (i) => i - 1,
      Home: () => 0,
      End: () => n - 1,
    };
    if (e.key === 'Escape') return setActive(null);
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    setActive((i) => Math.max(0, Math.min(n - 1, move(i ?? 0))));
  };

  const low = chart.values.indexOf(Math.min(...chart.values));
  const summary = t('today.chartSummary', {
    start: money(chart.values[0] ?? 0),
    low: money(chart.values[low] ?? 0),
    lowDate: shortDate(points[low]?.date ?? today, locale),
    end: money(chart.values.at(-1) ?? 0),
  });
  const point = active !== null ? points[active] : undefined;
  const negative = chart.min < 0;
  const zeroY = chart.y(0);
  const tipWidth = narrow ? 210 : 236;
  const tipLeft =
    active === null
      ? 0
      : chart.x(active) + 14 + tipWidth <= width
        ? chart.x(active) + 14
        : Math.max(0, chart.x(active) - 14 - tipWidth);

  return (
    <div
      ref={box}
      role="group"
      tabIndex={0}
      aria-label={`${t('today.ribbon')}. ${summary} ${t('today.chartKeys')}`}
      className="relative touch-pan-y rounded-xl outline-none select-none focus-visible:ring-3 focus-visible:ring-pen-soft"
      style={{ height }}
      onPointerMove={pick}
      onPointerDown={pick}
      onPointerLeave={(e) => {
        if (e.pointerType !== 'touch') setActive(null);
      }}
      onKeyDown={onKeyDown}
      onBlur={() => setActive(null)}
    >
      {width > 0 && (
        <svg width={width} height={height} aria-hidden className="block overflow-visible">
          <defs>
            <linearGradient id={`${uid}-wash`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--pen)" stopOpacity={0.2} />
              <stop offset="100%" stopColor="var(--pen)" stopOpacity={0} />
            </linearGradient>
            <clipPath id={`${uid}-below`}>
              <rect x={0} y={zeroY} width={width} height={Math.max(0, floor - zeroY)} />
            </clipPath>
          </defs>

          {chart.ticks.map((v) => {
            const ty = Math.round(chart.y(v)) + 0.5;
            const text = money(v, { compact: true });
            // The line starts where the labels sit: a label it runs through is left out (the
            // gridline stays), so today's point is never drawn over a number.
            const right = PAD.left + text.length * 6.4 + 4;
            const crossed = chart.values.some((value, i) => {
              if (chart.x(Math.max(0, i - 1)) > right) return false;
              const [a, b] = [chart.y(chart.values[Math.max(0, i - 1)]!), chart.y(value)];
              return Math.min(a, b) < ty + 2 && Math.max(a, b) > ty - 20;
            });
            return (
              <g key={v}>
                <line
                  x1={0}
                  x2={width}
                  y1={ty}
                  y2={ty}
                  className={v === 0 && negative ? 'stroke-ink-3/60' : 'stroke-rule'}
                />
                {!crossed && (
                  <text x={PAD.left} y={ty - 6} className="amount fill-ink-3 text-[11px]">
                    {text}
                  </text>
                )}
              </g>
            );
          })}

          <path d={chart.area} fill={`url(#${uid}-wash)`} />
          {negative && (
            <path d={chart.area} clipPath={`url(#${uid}-below)`} className="fill-loss/15" />
          )}
          <path
            d={chart.line}
            fill="none"
            className="stroke-pen"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          {chart.marks.map((m) => (
            <circle
              key={m.i}
              cx={chart.x(m.i)}
              cy={chart.y(chart.values[m.i]!)}
              r={m.kind === 'move' ? 3 : 4}
              strokeWidth={2}
              className={cn(
                'stroke-surface',
                m.kind === 'in' ? 'fill-gain' : m.kind === 'out' ? 'fill-spend' : 'fill-ink-3',
              )}
            />
          ))}
          {!chart.marks.some((m) => m.i === 0) && (
            <circle
              cx={chart.x(0)}
              cy={chart.y(chart.values[0] ?? 0)}
              r={4}
              strokeWidth={2}
              className="fill-pen stroke-surface"
            />
          )}

          {labels.map((l) => (
            <text
              key={l.text}
              x={l.x}
              y={l.y}
              textAnchor={l.anchor}
              className="amount fill-ink-2 stroke-surface text-[12px] font-medium"
              strokeWidth={4}
              strokeLinejoin="round"
              style={{ paintOrder: 'stroke' }}
            >
              {l.text}
            </text>
          ))}

          {ticksX.map((i) => (
            <text
              key={i}
              x={chart.x(i)}
              y={height - 6}
              textAnchor={i === 0 ? 'start' : chart.x(i) > width - 40 ? 'end' : 'middle'}
              className="fill-ink-3 text-[11px]"
            >
              {i === 0 ? t('common.today') : shortDate(points[i]!.date, locale)}
            </text>
          ))}

          {point && active !== null && (
            <g>
              <line
                x1={Math.round(chart.x(active)) + 0.5}
                x2={Math.round(chart.x(active)) + 0.5}
                y1={PAD.top - 12}
                y2={floor}
                className="stroke-ink-3/50"
              />
              <circle
                cx={chart.x(active)}
                cy={chart.y(point.balance)}
                r={5.5}
                strokeWidth={2.5}
                className="fill-pen stroke-surface"
              />
            </g>
          )}
        </svg>
      )}

      {width > 0 && n > 1 && (
        <RibbonDrops
          days={points.map((p) => p.date)}
          x={chart.x}
          step={(width - PAD.left - PAD.right) / (n - 1)}
        />
      )}

      {point && (
        <div
          className="pointer-events-none absolute top-1 z-10 rounded-xl border border-rule bg-surface px-3.5 py-3 text-sm shadow-lift"
          style={{ left: tipLeft, width: tipWidth }}
        >
          <p className="text-ink-3">{formatDay(point.date, today, locale)}</p>
          <p className={cn('amount mt-0.5 text-lg font-medium', point.balance < 0 && 'text-loss')}>
            {money(point.balance)}
          </p>
          {point.events.slice(0, 4).map((e) => {
            const out =
              e.kind === 'expense' ||
              (e.kind === 'transfer' && chart.marks.find((m) => m.i === active)?.kind === 'out');
            return (
              <p key={e.id} className="mt-1.5 flex items-center gap-2 text-ink-2">
                <span
                  aria-hidden
                  className={cn(
                    'h-0.5 w-2.5 shrink-0 rounded-full',
                    e.kind === 'income' ? 'bg-gain' : out ? 'bg-spend' : 'bg-ink-3',
                  )}
                />
                <span className="min-w-0 flex-1 truncate">{title(e)}</span>
                <span
                  className={cn(
                    'amount',
                    e.kind === 'income' ? 'text-gain' : out ? 'text-spend' : 'text-ink-3',
                  )}
                >
                  {money(e.kind === 'income' ? e.amount : out ? -e.amount : e.amount, {
                    signDisplay: e.kind === 'transfer' && !out ? 'auto' : 'exceptZero',
                  })}
                </span>
              </p>
            );
          })}
          {point.events.length > 4 && (
            <p className="mt-1.5 text-ink-3">+{point.events.length - 4}</p>
          )}
        </div>
      )}

      <p className="sr-only" aria-live="polite">
        {point ? `${formatDay(point.date, today, locale)}: ${money(point.balance)}` : ''}
      </p>
      {/* A table twin for screen readers (a table ignores the 1px box, so the wrapper clips it). */}
      <div className="sr-only">
        <table>
          <caption>{t('today.ribbon')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('tx.date')}</th>
              <th scope="col">{t('today.chartBalance')}</th>
              <th scope="col">{t('today.chartEvents')}</th>
            </tr>
          </thead>
          <tbody>
            {points
              .filter((p, i) => i === 0 || p.events.length)
              .map((p) => (
                <tr key={p.date}>
                  <td>{formatDay(p.date, today, locale)}</td>
                  <td>{money(p.balance)}</td>
                  <td>{p.events.map((e) => `${title(e)} ${money(e.amount)}`).join(', ')}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
