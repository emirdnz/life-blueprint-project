import {
  DndContext,
  DragOverlay,
  pointerWithin,
  useDndContext,
  useDroppable,
  type CollisionDetection,
  type DragEndEvent,
} from '@dnd-kit/core';
import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { LedgerView } from '@/data/queries';
import { signedAmount } from '@/domain/balances';
import type { Account, Transaction } from '@/domain/types';
import { KIND_ICONS } from '@/ui/accountIcons';
import { Amount } from '@/ui/Amount';
import { cn } from '@/ui/cn';
import { useDragSensors } from '@/ui/dnd';
import { shortDate, useIntlLocale, useTransactionTitle } from '@/ui/format';
import { useTransactionCommands } from './useTransactionCommands';

type Drop =
  | { type: 'done' }
  | { type: 'planned' }
  | { type: 'day'; date: string }
  | { type: 'account'; account: Account };

/** What letting go here would do to the entry; nothing when it would not change it. */
function dropOn(tx: Transaction, target: string, view: LedgerView): Drop | undefined {
  const [kind, value = ''] = target.split(/:(.*)/);
  if (kind === 'col' && (value === 'done' || value === 'planned'))
    return tx.status === value ? undefined : { type: value };
  if (kind === 'day') return tx.date === value ? undefined : { type: 'day', date: value };
  const account = kind === 'acc' ? view.accountById.get(value) : undefined;
  return account && account.id !== tx.accountId ? { type: 'account', account } : undefined;
}

/** Small targets lie over big ones: an account first, then a day, then a whole list. */
const ORDER = ['acc', 'day', 'col'];
const rank = (id: string | number) => ORDER.indexOf(String(id).split(':')[0] ?? '');
const smallestFirst: CollisionDetection = (args) =>
  pointerWithin(args).sort((a, b) => rank(a.id) - rank(b.id));

/**
 * Entries that can be picked up and dropped: on a list (it happened / it is still to come), on a day
 * (its new date) or on an account (how it was paid). The card in hand says what a drop will do.
 */
export function TransactionDnd({ view, children }: { view: LedgerView; children: ReactNode }) {
  const { markDone, move, payFrom, planAgain } = useTransactionCommands();
  const [held, setHeld] = useState<Transaction | null>(null);
  const sensors = useDragSensors();

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setHeld(null);
    const tx = view.transactions.find((x) => x.id === active.id);
    const drop = tx && over ? dropOn(tx, String(over.id), view) : undefined;
    if (!tx || !drop) return;
    if (drop.type === 'done') void markDone(tx, view.today);
    else if (drop.type === 'planned') void planAgain(tx, view.today);
    else if (drop.type === 'day') void move(tx, drop.date, view.today);
    else void payFrom(tx, drop.account);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={smallestFirst}
      // Every target stays on screen; only the line of days on a phone scrolls, sideways.
      autoScroll={{ threshold: { x: 0.12, y: 0 } }}
      onDragStart={({ active }) =>
        setHeld(view.transactions.find((tx) => tx.id === active.id) ?? null)
      }
      onDragEnd={onDragEnd}
      onDragCancel={() => setHeld(null)}
    >
      {children}
      {held && held.kind !== 'transfer' && <AccountDock tx={held} view={view} />}
      {createPortal(
        <DragOverlay dropAnimation={null} className="pointer-events-none">
          {held && <HeldCard tx={held} view={view} />}
        </DragOverlay>,
        document.body,
      )}
    </DndContext>
  );
}

function HeldCard({ tx, view }: { tx: Transaction; view: LedgerView }) {
  const { t } = useTranslation();
  const locale = useIntlLocale();
  const title = useTransactionTitle();
  const { over } = useDndContext();
  const drop = over ? dropOn(tx, String(over.id), view) : undefined;
  return (
    <div className="w-fit max-w-72 rounded-xl border border-rule bg-surface px-3.5 py-2 text-sm shadow-lift">
      <span className="flex items-center gap-3 font-medium">
        <span className="min-w-0 truncate">{title(tx)}</span>
        <Amount
          value={signedAmount(tx)}
          signed={tx.kind !== 'transfer'}
          tone={tx.kind === 'income' ? 'gain' : tx.kind === 'transfer' ? 'muted' : 'spend'}
        />
      </span>
      <span className={cn('block text-[0.8125rem]', drop ? 'font-medium text-pen' : 'text-ink-3')}>
        {!drop
          ? t('drop.hint')
          : drop.type === 'done'
            ? t('drop.done')
            : drop.type === 'planned'
              ? t('drop.planned')
              : drop.type === 'day'
                ? t('drop.day', { date: shortDate(drop.date, locale) })
                : t('drop.account', { account: drop.account.name })}
      </span>
    </div>
  );
}

/** While an entry is in hand, the accounts line up at the bottom: drop it on how it was paid. */
function AccountDock({ tx, view }: { tx: Transaction; view: LedgerView }) {
  const { t } = useTranslation();
  const accounts = view.accounts
    .filter((a) => !a.archived && a.id !== tx.accountId && a.kind !== 'loan' && a.kind !== 'person')
    .slice(0, 4);
  if (!accounts.length) return null;
  return (
    <div className="fixed inset-x-3 bottom-24 z-40 mx-auto flex w-fit max-w-[calc(100vw-1.5rem)] flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-rule bg-surface p-1.5 shadow-lift sm:bottom-5 sm:gap-2 sm:p-2">
      <span className="px-2 text-sm text-ink-3 max-sm:hidden">{t('drop.dock')}</span>
      {accounts.map((a) => (
        <DockTarget key={a.id} account={a} />
      ))}
    </div>
  );
}

function DockTarget({ account }: { account: Account }) {
  const { setNodeRef, isOver } = useDroppable({ id: `acc:${account.id}` });
  const Icon = KIND_ICONS[account.kind];
  return (
    <span
      ref={setNodeRef}
      className={cn(
        'flex h-12 items-center gap-1.5 rounded-xl border border-dashed px-2.5 text-[0.8125rem] font-medium transition-colors sm:gap-2 sm:px-4 sm:text-sm',
        isOver ? 'border-pen bg-pen-soft text-ink' : 'border-ink-3/50 text-ink-2',
      )}
    >
      <Icon className="size-4" strokeWidth={1.75} />
      <span className="max-w-32 truncate">{account.name}</span>
    </span>
  );
}
