import { TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { BudgetMonth } from '@/domain/budget';
import { Amount } from '@/ui/Amount';
import { cn } from '@/ui/cn';
import { useMoney } from '@/ui/format';
import { Sheet } from '@/ui/Sheet';
import { MoneyText } from './MoneyText';

/** Where the month's income goes: envelopes, loans and savings, and what is left without a job. */
export function PlanSheet({
  open,
  month,
  onClose,
}: {
  open: boolean;
  month: BudgetMonth;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const parts = [
    {
      key: 'envelopes',
      value: month.budgeted,
      swatch: 'bg-chart-spend',
      label: t('budget.envelopes'),
    },
    { key: 'reserved', value: month.reserved, swatch: 'bg-chart-pen', label: t('budget.reserved') },
    {
      key: 'free',
      value: Math.max(0, month.free),
      swatch: 'bg-sunken ring-1 ring-rule ring-inset',
      label: t('budget.free'),
    },
  ];
  const drawn = parts.filter((p) => p.value > 0);
  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()} title={t('budget.plan')}>
      <p className="text-[0.9375rem] text-ink-2">
        {month.income > 0 ? (
          <MoneyText k="budget.incomeLine" amount={month.income} strong />
        ) : (
          t('budget.noIncome')
        )}
      </p>
      {drawn.length > 0 && (
        <div
          role="img"
          aria-label={t('budget.allocation', {
            income: money(month.income),
            budgeted: money(month.budgeted),
            reserved: money(month.reserved),
            free: money(month.free),
          })}
          className="mt-4 flex h-3 w-full gap-0.5 overflow-hidden rounded-full"
        >
          {drawn.map((p) => (
            <span key={p.key} className={p.swatch} style={{ flexGrow: p.value, flexBasis: 0 }} />
          ))}
        </div>
      )}
      <ul className="mt-4 flex flex-col">
        {parts.map((p) => (
          <li
            key={p.key}
            className="flex items-center gap-2.5 border-b border-rule py-2.5 last:border-0"
          >
            <span aria-hidden className={cn('size-2.5 rounded-full', p.swatch)} />
            <span className="flex-1 text-[0.9375rem] text-ink-2">{p.label}</span>
            <Amount value={p.value} className="font-medium" />
          </li>
        ))}
      </ul>
      {month.income > 0 && month.free < 0 && (
        <p className="mt-2 flex items-center gap-2 text-sm font-medium text-loss">
          <TriangleAlert className="size-4 shrink-0" />
          <span>
            <MoneyText k="budget.over" amount={-month.free} />
          </span>
        </p>
      )}
    </Sheet>
  );
}
