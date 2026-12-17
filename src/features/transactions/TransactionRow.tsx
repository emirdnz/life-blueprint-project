import { CalendarClock, Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { LedgerView } from '@/data/queries';
import { wholeAmount } from '@/domain/advances';
import { signedAmount } from '@/domain/balances';
import { canPostpone, interestOf } from '@/domain/postpone';
import type { Transaction } from '@/domain/types';
import { Amount } from '@/ui/Amount';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { cn } from '@/ui/cn';
import { draggableClass } from '@/ui/dnd';
import { useCategoryLabel, useMoney, useTransactionTitle } from '@/ui/format';
import { useEditor } from './editorContext';
import { useHeldRow } from './transactionDrag';
import { useTransactionCommands } from './useTransactionCommands';

/**
 * One entry on one line. Click opens it, dragging it picks it up (inside a `TransactionDnd`), and a
 * plan has a tick to say it happened. `aside` is the quiet word before the amount.
 */
export function TransactionRow({
  tx,
  view,
  aside,
}: {
  tx: Transaction;
  view: LedgerView;
  aside?: string;
}) {
  const { t } = useTranslation();
  const { openEdit, openPostpone } = useEditor();
  const { markDone } = useTransactionCommands();
  const title = useTransactionTitle();
  const categoryLabel = useCategoryLabel();
  const money = useMoney();
  const { setNodeRef, listeners, dragging } = useHeldRow(tx);
  const category = tx.categoryId ? view.categoryById.get(tx.categoryId) : undefined;
  const planned = tx.status === 'planned';
  const overdue = planned && tx.date < view.today;
  const name = title(tx);

  return (
    <div
      ref={setNodeRef}
      className={cn('flex min-w-0 flex-1 items-center gap-1', dragging && 'opacity-40')}
    >
      <button
        type="button"
        onClick={() => openEdit(tx)}
        title={tx.note && category ? `${name} (${categoryLabel(category)})` : name}
        {...listeners}
        className={cn(
          'flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-xl px-1.5 text-left text-sm transition-colors hover:bg-sunken',
          draggableClass,
        )}
      >
        <CategoryIcon
          icon={tx.kind === 'transfer' ? 'transfer' : category?.icon}
          income={tx.kind === 'income'}
          className="size-7 [&_svg]:size-4"
        />
        <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
        {tx.series?.mode === 'split' && (
          <span className="amount shrink-0 text-xs text-ink-3">
            {tx.series.index}/{tx.series.count}
          </span>
        )}
        {tx.advance && (
          <span
            className="amount shrink-0 text-xs text-ink-3"
            title={t('tx.advanceTaken', {
              whole: money(wholeAmount(tx)),
              taken: money(tx.advance.amount),
            })}
          >
            {t('tx.lessAdvance', { amount: money(-tx.advance.amount) })}
          </span>
        )}
        {tx.postponed && (
          <span className="amount shrink-0 text-xs text-ink-3 max-sm:hidden">
            {interestOf(tx) > 0
              ? t('postpone.withInterest', { amount: money(interestOf(tx)) })
              : t('postpone.badge')}
          </span>
        )}
        {overdue ? (
          <span className="shrink-0 rounded-full bg-warn-soft px-2 text-xs leading-5 text-warn">
            {t('today.overdue')}
          </span>
        ) : (
          aside && <span className="max-w-28 shrink-0 truncate text-xs text-ink-3">{aside}</span>
        )}
        <Amount
          value={signedAmount(tx)}
          signed={tx.kind !== 'transfer'}
          tone={tx.kind === 'income' ? 'gain' : tx.kind === 'transfer' ? 'muted' : 'spend'}
          className="shrink-0 font-medium"
        />
      </button>
      {canPostpone(tx) && (
        <button
          type="button"
          onClick={() => openPostpone(tx)}
          title={t('postpone.action')}
          aria-label={`${t('postpone.action')}: ${name}`}
          className="grid size-10 shrink-0 place-items-center rounded-xl text-ink-3 transition-colors hover:bg-sunken hover:text-ink sm:size-8"
        >
          <CalendarClock className="size-4" />
        </button>
      )}
      {planned && (
        <button
          type="button"
          onClick={() => void markDone(tx, view.today)}
          title={t('today.markDone')}
          aria-label={`${t('today.markDone')}: ${name}`}
          className="grid size-10 shrink-0 place-items-center rounded-xl text-pen transition-colors hover:bg-pen-soft sm:size-8 sm:ring-1 sm:ring-rule"
        >
          <Check className="size-4" />
        </button>
      )}
    </div>
  );
}
