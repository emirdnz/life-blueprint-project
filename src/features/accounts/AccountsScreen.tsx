import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Plus } from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useLedger, useLedgerActions, type LedgerView } from '@/data/queries';
import { sumBalances } from '@/domain/balances';
import { planOf } from '@/domain/debtPlan';
import { nextPayment } from '@/domain/postpone';
import type { Account, Transaction } from '@/domain/types';
import { KIND_ICONS } from '@/ui/accountIcons';
import { nearDate, useIntlLocale } from '@/ui/format';
import { useEditor } from '../transactions/editorContext';
import type { Draft } from '../transactions/TransactionSheet';
import { Amount } from '@/ui/Amount';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { draggableClass, MOUSE_DRAG, pointerOnly, TOUCH_DRAG } from '@/ui/dnd';
import { ScreenTitle } from '../shell/ScreenTitle';
import { AccountSheet } from './AccountSheet';

/**
 * Two drags share the list: the handle changes the order, the card itself carries money. A held card
 * looks for another card under the pointer (`to:`), a held handle for the nearest place.
 */
const collision: CollisionDetection = (args) => {
  const money = String(args.active.id).startsWith('money:');
  const droppableContainers = args.droppableContainers.filter(
    (c) => String(c.id).startsWith('to:') === money,
  );
  return (money ? pointerWithin : closestCenter)({ ...args, droppableContainers });
};

/**
 * The transfer two accounts suggest. Paying a debt that has a payment planned is that payment
 * happening today (`settles`): a second entry next to it would leave the plan one payment too long.
 * Otherwise a new one for what is owed.
 */
function transferBetween(
  from: Account,
  to: Account,
  view: LedgerView,
): { settles: Transaction } | { draft: Partial<Draft> } {
  const owedBy = (account: Account) => {
    const balance = view.balances.get(account.id) ?? 0;
    return account.kind === 'person' && balance > 0;
  };
  const due = owedBy(from)
    ? nextPayment(from.id, view.accounts, view.transactions, view.today, 'them')
    : DEBT_KINDS.has(to.kind)
      ? nextPayment(to.id, view.accounts, view.transactions, view.today)
      : undefined;
  if (due?.stored)
    return {
      settles: {
        ...due.tx,
        accountId: from.id,
        toAccountId: to.id,
        status: 'done',
        date: view.today,
      },
    };
  const owed = -(view.balances.get(to.id) ?? 0);
  return {
    draft: {
      kind: 'transfer',
      accountId: from.id,
      toAccountId: to.id,
      amount: owedBy(from)
        ? view.balances.get(from.id)
        : (due?.tx.amount ??
          ((to.kind === 'card' || to.kind === 'person') && owed > 0 ? owed : undefined)),
    },
  };
}

/** Debts live on their own screen: cards, loans and people. Everything else is the wallet. */
const DEBT_KINDS: ReadonlySet<Account['kind']> = new Set(['card', 'loan', 'person']);
export type AccountGroup = 'wallet' | 'debts';

export function AccountsScreen({ group }: { group?: AccountGroup } = {}) {
  const { t } = useTranslation();
  const { view } = useLedger();
  const actions = useLedgerActions();
  const [editing, setEditing] = useState<Account | 'new' | null>(null);
  const { openNew, openEdit } = useEditor();
  const [held, setHeld] = useState<Account | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, MOUSE_DRAG),
    useSensor(TouchSensor, TOUCH_DRAG),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  if (!view) return null;
  const shown = group
    ? view.accounts.filter((a) => (group === 'debts') === DEBT_KINDS.has(a.kind))
    : view.accounts;
  const total = sumBalances(shown, view.balances);
  // On the debts screen the headline is what you owe, written without a minus sign.
  const owe = -shown
    .filter((a) => !a.archived)
    .reduce((sum, a) => sum + Math.min(0, view.balances.get(a.id) ?? 0), 0);
  const owedToYou = shown
    .filter((a) => !a.archived && a.kind === 'person')
    .reduce((sum, a) => sum + Math.max(0, view.balances.get(a.id) ?? 0), 0);

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setHeld(null);
    if (!over || active.id === over.id) return;
    if (held) {
      const to = view.accountById.get(String(over.id).slice(3));
      if (!to || to.id === held.id) return;
      const suggested = transferBetween(held, to, view);
      if ('settles' in suggested) openEdit(suggested.settles);
      else openNew(suggested.draft);
      return;
    }
    const from = view.accounts.findIndex((a) => a.id === active.id);
    const to = view.accounts.findIndex((a) => a.id === over.id);
    void actions
      .reorderAccounts(arrayMove(view.accounts, from, to))
      .then(() => toast(t('accounts.reordered')));
  };

  return (
    <div className="flex flex-col gap-4 lg:h-[calc(100dvh-3.5rem)]">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <ScreenTitle screen={group ?? 'wallet'} tour="accounts">
          {group ? t(group === 'debts' ? 'nav.debts' : 'nav.wallet') : t('accounts.title')}
        </ScreenTitle>
        <Button data-tour="add" variant="primary" onClick={() => setEditing('new')}>
          <Plus />
          {t('accounts.add')}
        </Button>
      </header>
      <p data-tour="total" className="flex w-fit flex-wrap items-baseline gap-x-3">
        <Amount
          value={group === 'debts' ? owe : total}
          tone={group === 'debts' ? (owe > 0 ? 'loss' : 'plain') : total < 0 ? 'loss' : 'plain'}
          className="font-display text-4xl font-medium"
        />
        <span className="text-sm text-ink-3">
          {t(
            group === 'debts'
              ? 'accounts.debtTotal'
              : group === 'wallet'
                ? 'accounts.walletTotal'
                : 'accounts.total',
          )}
        </span>
        {group === 'debts' && owedToYou > 0 && (
          <span className="text-sm text-ink-3">
            {t('accounts.owesYou')}: <Amount value={owedToYou} tone="gain" />
          </span>
        )}
      </p>

      {shown.length ? (
        <div className="flex flex-col lg:min-h-0 lg:flex-1">
          <DndContext
            sensors={sensors}
            collisionDetection={collision}
            onDragStart={({ active }) => {
              const id = String(active.id);
              setHeld(id.startsWith('money:') ? (view.accountById.get(id.slice(6)) ?? null) : null);
            }}
            onDragEnd={onDragEnd}
            onDragCancel={() => setHeld(null)}
          >
            <SortableContext items={shown.map((a) => a.id)} strategy={rectSortingStrategy}>
              {/* Two columns on wide screens so every account is in view; a long list scrolls inside. */}
              <ul
                data-tour="list"
                className="-m-1 grid grid-cols-1 content-start gap-2 p-1 lg:min-h-0 lg:overflow-y-auto xl:grid-cols-2"
              >
                {shown.map((account) => (
                  <SortableAccount
                    key={account.id}
                    account={account}
                    view={view}
                    held={held}
                    onOpen={() => setEditing(account)}
                  />
                ))}
              </ul>
            </SortableContext>
            {createPortal(
              <DragOverlay dropAnimation={null} className="pointer-events-none">
                {held && (
                  <span className="block w-fit rounded-xl border border-rule bg-surface px-3.5 py-2 text-sm shadow-lift">
                    <span className="block font-medium">{held.name}</span>
                    <span className="block text-[0.8125rem] text-ink-3">
                      {t('accounts.heldHint')}
                    </span>
                  </span>
                )}
              </DragOverlay>,
              document.body,
            )}
          </DndContext>
          <p className="mt-3 text-sm text-ink-3">{t('accounts.dragHint')}</p>
        </div>
      ) : (
        <p className="text-ink-3">{t('accounts.empty')}</p>
      )}

      <AccountSheet
        key={editing === 'new' ? 'new' : (editing?.id ?? 'closed')}
        account={editing === 'new' ? undefined : (editing ?? undefined)}
        open={editing !== null}
        onClose={() => setEditing(null)}
        nextOrder={view.accounts.length}
        defaultKind={group === 'debts' ? 'card' : undefined}
      />
    </div>
  );
}

function SortableAccount({
  account,
  view,
  held,
  onOpen,
}: {
  account: Account;
  view: LedgerView;
  /** The account whose money is being dragged, if any. */
  held: Account | null;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const locale = useIntlLocale();
  const { openNew, openEdit, openPostpone } = useEditor();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: account.id,
  });
  const {
    setNodeRef: moneyRef,
    listeners: moneyListeners,
    isDragging: moneyHeld,
  } = useDraggable({ id: `money:${account.id}`, disabled: account.archived });
  const { setNodeRef: dropRef, isOver } = useDroppable({
    id: `to:${account.id}`,
    disabled: account.archived,
  });
  const target = held !== null && held.id !== account.id && !account.archived;
  const Icon = KIND_ICONS[account.kind];
  const balance = view.balances.get(account.id) ?? 0;
  const person = account.kind === 'person';
  // Money owed: a card or loan to pay off, or a person you owe; a person who owes you can be collected from.
  const owes = (account.kind === 'card' || account.kind === 'loan' || person) && balance < 0;
  const owed = person && balance > 0;
  const due =
    (owes || owed) && !account.archived
      ? nextPayment(account.id, view.accounts, view.transactions, view.today, owed ? 'them' : 'me')
      : undefined;
  const instalments =
    account.kind === 'loan' || person || account.kind === 'card'
      ? planOf(account, view.transactions).length
      : 0;
  const payFrom =
    view.accounts.find((a) => !a.archived && a.kind === 'bank') ??
    view.accounts.find((a) => !a.archived && a.kind === 'cash');
  const pay = () => {
    if (!payFrom) return;
    // The planned payment keeps the account it was planned with.
    const other =
      (due?.stored && view.accountById.get((owed ? due.tx.toAccountId : due.tx.accountId) ?? '')) ||
      payFrom;
    const suggested = owed
      ? transferBetween(account, other, view)
      : transferBetween(other, account, view);
    if ('settles' in suggested) openEdit(suggested.settles);
    else openNew(suggested.draft);
  };
  // Who owes whom, when the next payment falls, how many are left.
  const facts = [
    person &&
      t(balance > 0 ? 'accounts.owesYou' : balance < 0 ? 'accounts.youOwe' : 'accounts.settled'),
    due &&
      t(account.kind === 'card' && !due.stored ? 'accounts.dueOn' : 'accounts.nextOn', {
        date: nearDate(due.tx.date, view.today, locale),
      }),
    instalments > 0 && t('accounts.remaining', { count: instalments }),
  ].filter(Boolean);
  const subtitle = account.archived
    ? t('accounts.archived')
    : facts.length
      ? facts.join(' · ')
      : account.kind === 'savings' || account.kind === 'loan'
        ? t('accounts.excluded')
        : t(`accounts.kinds.${account.kind}`);
  return (
    <li
      ref={(node) => {
        setNodeRef(node);
        dropRef(node);
      }}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        'flex items-center gap-x-2 rounded-2xl border border-rule bg-surface pr-4 pl-1.5 max-sm:flex-wrap',
        isDragging && 'relative z-10 shadow-lift',
        target && 'border-dashed border-pen/60',
        target && isOver && 'border-solid border-pen bg-pen-soft',
        moneyHeld && 'opacity-40',
        account.archived && 'opacity-60',
      )}
    >
      <button
        ref={setActivatorNodeRef}
        type="button"
        aria-label={t('accounts.reorder', { name: account.name })}
        title={t('accounts.reorder', { name: account.name })}
        className="touch-none rounded-lg p-2 text-ink-3 hover:bg-sunken hover:text-ink active:cursor-grabbing"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="size-5" />
      </button>
      <button
        ref={moneyRef}
        type="button"
        onClick={onOpen}
        {...pointerOnly(moneyListeners)}
        className={cn(
          'flex min-h-17 min-w-0 flex-1 items-center gap-3.5 py-3 text-left',
          draggableClass,
        )}
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-sunken text-ink-2 max-sm:hidden">
          <Icon className="size-[1.15rem]" strokeWidth={1.75} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[0.9375rem] font-medium">{account.name}</span>
          {/* "Nakit" under an account called Nakit says nothing. */}
          {subtitle !== account.name && (
            <span className="block text-sm text-ink-3 sm:truncate">{subtitle}</span>
          )}
        </span>
        {/* A card owes money by nature (soft); an overdrawn cash or bank account is a warning (strong). */}
        <Amount
          value={balance}
          tone={
            balance < 0
              ? account.kind === 'card' || account.kind === 'loan' || person
                ? 'spend'
                : 'loss'
              : 'plain'
          }
          className="text-[0.9375rem] font-medium"
        />
      </button>
      {(owes || owed) && payFrom && !account.archived && (
        // On a phone the buttons get a line of their own, so the name and the amount are readable.
        <span className="flex items-center gap-2 max-sm:w-full max-sm:justify-end max-sm:pb-3">
          {due && (
            <Button
              variant="ghost"
              size="sm"
              className="px-2"
              aria-label={`${t('postpone.action')}: ${account.name}`}
              onClick={() => openPostpone(due.tx)}
            >
              {t('postpone.action')}
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            aria-label={`${t(owed ? 'accounts.collect' : 'accounts.pay')}: ${account.name}`}
            onClick={pay}
          >
            {t(owed ? 'accounts.collect' : 'accounts.pay')}
          </Button>
        </span>
      )}
    </li>
  );
}
