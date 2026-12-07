import { useDraggable, useDroppable } from '@dnd-kit/core';
import { Check, Gauge, Plus, TriangleAlert, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { LedgerView } from '@/data/queries';
import type { Envelope, EnvelopeStatus } from '@/domain/budget';
import type { Category, Id, Minor } from '@/domain/types';
import { Amount } from '@/ui/Amount';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { cn } from '@/ui/cn';
import { draggableClass, pointerOnly } from '@/ui/dnd';
import { useCategoryLabel, useMoney } from '@/ui/format';
import { MoneyText } from './MoneyText';

/** A meter's fill carries the state; its track is a lighter step of the same colour. */
const STATUS: Record<
  EnvelopeStatus,
  { fill: string; track: string; text: string; border: string; icon: LucideIcon }
> = {
  ok: {
    fill: 'bg-chart-pen',
    track: 'bg-pen-soft',
    text: 'text-ink-3',
    border: 'border-rule',
    icon: Check,
  },
  fast: {
    fill: 'bg-warn',
    track: 'bg-warn-soft',
    text: 'text-warn',
    border: 'border-warn/40',
    icon: Gauge,
  },
  short: {
    fill: 'bg-loss',
    track: 'bg-loss-soft',
    text: 'text-loss',
    border: 'border-loss/40',
    icon: TriangleAlert,
  },
  over: {
    fill: 'bg-loss',
    track: 'bg-loss-soft',
    text: 'text-loss',
    border: 'border-loss/40',
    icon: TriangleAlert,
  },
};

/** One envelope: its name, what is left in it, one bar. A word appears only when something is wrong. */
export function EnvelopeBox({
  envelope,
  view,
  held,
  onOpen,
}: {
  envelope: Envelope;
  view: LedgerView;
  /** The envelope being dragged now, if any. */
  held: Id | null;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const category = view.categoryById.get(envelope.categoryId);
  const name = useCategoryLabel()(category);
  const { setNodeRef: dragRef, listeners, isDragging } = useDraggable({ id: envelope.categoryId });
  const { setNodeRef: dropRef, isOver } = useDroppable({ id: `env:${envelope.categoryId}` });
  const { status, left, planned, limit, spent } = envelope;
  const style = STATUS[status];
  const Icon = style.icon;
  const fill = limit > 0 ? Math.min(1, spent / limit) : spent > 0 ? 1 : 0;
  // Only when the plans do not fit: the paler part shows them filling the rest of the bar.
  const ahead = status === 'short' ? 1 - fill : 0;
  const target = held !== null && held !== envelope.categoryId;

  return (
    <li ref={dropRef} className="min-w-0">
      <button
        ref={dragRef}
        type="button"
        onClick={onOpen}
        {...pointerOnly(listeners)}
        className={cn(
          'flex h-full w-full flex-col rounded-2xl border bg-surface px-3 pt-2.5 pb-3 text-left transition-colors hover:border-ink-3 sm:px-4 sm:pt-3 sm:pb-3.5',
          draggableClass,
          style.border,
          target && 'border-dashed border-pen/60',
          target && isOver && 'border-solid border-pen bg-pen-soft',
          isDragging && 'opacity-40',
        )}
      >
        <span className="flex w-full items-center gap-2 text-sm">
          <CategoryIcon icon={category?.icon} className="size-7 [&_svg]:size-4" />
          <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
          {status !== 'ok' && (
            <span
              className={cn(
                'flex shrink-0 items-center gap-1 text-xs font-medium max-sm:hidden',
                style.text,
              )}
            >
              <Icon className="size-3.5" strokeWidth={2} />
              {t(`budget.status.${status}`)}
            </span>
          )}
        </span>
        <span className="mt-1.5 flex items-baseline gap-1.5">
          <Amount
            // Whole amounts read at a glance; the window behind the box has the cents.
            value={Math.floor(Math.abs(left) / 100) * 100}
            tone={left < 0 ? 'loss' : 'plain'}
            className="font-display text-[1.4rem] leading-tight font-medium sm:text-[1.6rem]"
          />
          <span className={cn('text-sm', left < 0 ? 'text-loss' : 'text-ink-3')}>
            {t(left < 0 ? 'budget.wordOver' : 'budget.wordLeft')}
          </span>
          {status === 'short' && (
            <span className="ml-auto truncate text-xs text-loss max-sm:hidden">
              <MoneyText k="budget.shortBy" amount={Math.ceil((planned - left) / 100) * 100} />
            </span>
          )}
        </span>
        {status !== 'ok' && (
          <span
            className={cn(
              'flex items-center gap-1 pt-0.5 pb-1.5 text-xs font-medium sm:hidden',
              style.text,
            )}
          >
            <Icon className="size-3.5 shrink-0" strokeWidth={2} />
            {t(`budget.status.${status}`)}
          </span>
        )}
        <span
          role="meter"
          aria-label={name}
          aria-valuemin={0}
          aria-valuemax={limit}
          aria-valuenow={Math.min(spent, limit)}
          aria-valuetext={`${money(spent)} / ${money(limit)}`}
          className={cn(
            'relative mt-auto block h-2 w-full shrink-0 rounded-full sm:mt-2',
            style.track,
          )}
        >
          <span
            className={cn('absolute inset-y-0 left-0 rounded-full', style.fill)}
            style={{ width: `${fill * 100}%` }}
          />
          {ahead > 0 && (
            <span
              className={cn('absolute inset-y-0 right-0 rounded-full opacity-45', style.fill)}
              style={{ width: `${ahead * 100}%` }}
            />
          )}
        </span>
      </button>
    </li>
  );
}

/** Money went out of a category that has no envelope yet: one click gives it one. */
export function UnbudgetedBox({
  category,
  spent,
  onAdd,
}: {
  category: Category | undefined;
  spent: Minor;
  onAdd: () => void;
}) {
  const { t } = useTranslation();
  const name = useCategoryLabel()(category) || t('report.other');
  return (
    <li className="min-w-0">
      <button
        type="button"
        disabled={!category}
        onClick={onAdd}
        aria-label={category ? t('budget.addFor', { name }) : undefined}
        className="flex h-full w-full flex-col rounded-2xl border border-dashed border-rule px-3 pt-2.5 pb-3 text-left transition-colors enabled:hover:border-ink-3 sm:px-4 sm:pt-3 sm:pb-3.5"
      >
        <span className="flex w-full items-center gap-2 text-sm text-ink-2">
          <CategoryIcon icon={category?.icon} className="size-7 [&_svg]:size-4" />
          <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
        </span>
        <span className="mt-1.5 text-sm text-ink-3">
          <MoneyText k="budget.spentNoEnvelope" amount={spent} strong />
        </span>
        {category && (
          <span className="mt-auto flex items-center gap-1 pt-1 text-sm font-medium text-pen">
            <Plus className="size-4" />
            {t('budget.add')}
          </span>
        )}
      </button>
    </li>
  );
}
