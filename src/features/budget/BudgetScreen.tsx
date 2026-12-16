import { DndContext, DragOverlay, pointerWithin, type DragEndEvent } from '@dnd-kit/core';
import { ChevronLeft, ChevronRight, Plus, Sparkles, TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useLedger, useLedgerActions, type LedgerView } from '@/data/queries';
import { budgetMonth, byUrgency, suggestBudgets, type BudgetMonth } from '@/domain/budget';
import { addMonthsIso, daysBetween, monthEnd, monthStart, todayIso } from '@/domain/dates';
import { goalStates } from '@/domain/goals';
import type { Goal, Id } from '@/domain/types';
import { Button } from '@/ui/Button';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { cn } from '@/ui/cn';
import { useDragSensors } from '@/ui/dnd';
import { monthTitle, useCategoryLabel, useIntlLocale } from '@/ui/format';
import { ScreenTitle } from '../shell/ScreenTitle';
import { useEditor } from '../transactions/editorContext';
import { EnvelopeBox, UnbudgetedBox } from './EnvelopeBox';
import { EnvelopeSheet, MoveSheet } from './EnvelopeSheet';
import { Goals } from './Goals';
import { GoalMoveSheet } from './GoalMoveSheet';
import { GoalSheet } from './GoalSheet';
import { MoneyText } from './MoneyText';
import { PlanSheet } from './PlanSheet';

const card = 'rounded-2xl border border-rule bg-surface';

/**
 * "How much is left for what?" One box per envelope with one number, the ones in trouble first, and
 * goals beside them. Everything else — the plan, the limits, what was spent — opens with a click.
 */
export function BudgetScreen() {
  const { t } = useTranslation();
  const { view } = useLedger();
  const actions = useLedgerActions();
  const locale = useIntlLocale();
  const { openNew } = useEditor();
  const sensors = useDragSensors();
  const [anchor, setAnchor] = useState(() => view?.today ?? todayIso());
  const [envelope, setEnvelope] = useState<{ editing?: Id; preset?: Id } | null>(null);
  const [goal, setGoal] = useState<Goal | 'new' | null>(null);
  const [move, setMove] = useState<{ from: Id; to?: Id } | null>(null);
  const [toGoal, setToGoal] = useState<{ from: Id; goal: Goal } | null>(null);
  const [plan, setPlan] = useState(false);
  const [held, setHeld] = useState<Id | null>(null);
  const month = useMemo(
    () =>
      view
        ? budgetMonth(view.budgets, view.accounts, view.transactions, anchor, view.today)
        : undefined,
    [view, anchor],
  );
  const goals = useMemo(
    () => (view ? goalStates(view.goals, view.accounts, view.transactions, view.today) : []),
    [view],
  );
  if (!view || !month) return null;

  const current = monthStart(view.today) === month.month;
  // Money goes to a goal today, so this month's envelope says what can be spared, whichever is shown.
  const thisMonth =
    current || !toGoal
      ? month
      : budgetMonth(view.budgets, view.accounts, view.transactions, view.today, view.today);
  const savings = view.accounts.find((a) => !a.archived && a.kind === 'savings');
  const payFrom =
    view.accounts.find((a) => !a.archived && a.kind === 'bank') ??
    view.accounts.find((a) => !a.archived && a.kind === 'cash');

  const suggest = async () => {
    const list = suggestBudgets(view.transactions, view.today);
    if (!list.length) return;
    await actions.patchMeta({ budgets: list });
    const suggested = new Set(list.map((b) => b.categoryId));
    const undo = () =>
      void actions.patchMeta(({ budgets: latest = [] }) => ({
        budgets: latest.filter((b) => !suggested.has(b.categoryId)),
      }));
    toast(t('budget.suggested', { count: list.length }), {
      action: { label: t('tx.undo'), onClick: undo },
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setHeld(null);
    const from = String(active.id);
    const [kind, id = ''] = String(over?.id ?? '').split(/:(.*)/);
    if (kind === 'env' && id !== from) setMove({ from, to: id });
    if (kind !== 'goal') return;
    const target = view.goals.find((g) => g.id === id);
    if (!target) return;
    if (savings && payFrom) setToGoal({ from, goal: target });
    else toast(t('budget.goalNoSavings'));
  };

  return (
    <div className="flex flex-col gap-3 lg:h-[calc(100dvh-3.5rem)]">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <ScreenTitle screen="budget" tour="budget">
          {t('budget.title')}
        </ScreenTitle>
        <div className="flex items-center gap-1">
          {!current && (
            <Button variant="ghost" size="sm" onClick={() => setAnchor(view.today)}>
              {t('budget.thisMonth')}
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('budget.prev')}
            onClick={() => setAnchor(addMonthsIso(month.month, -1))}
          >
            <ChevronLeft />
          </Button>
          <span className="min-w-32 text-center text-[0.9375rem] font-medium">
            {monthTitle(month.month, locale)}
          </span>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('budget.next')}
            onClick={() => setAnchor(addMonthsIso(month.month, 1))}
          >
            <ChevronRight />
          </Button>
        </div>
      </header>

      <Headline month={month} view={view} current={current} onPlan={() => setPlan(true)} />

      <DndContext
        sensors={sensors}
        collisionDetection={pointerWithin}
        onDragStart={({ active }) => setHeld(String(active.id))}
        onDragEnd={onDragEnd}
        onDragCancel={() => setHeld(null)}
      >
        <div className="grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-12">
          <section
            data-tour="envelopes"
            aria-labelledby="envelopes-title"
            className="flex flex-col gap-2 lg:col-span-8 lg:min-h-0"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 id="envelopes-title" className="text-[0.9375rem] font-medium">
                {t('budget.envelopes')}
              </h2>
              <Button size="sm" onClick={() => setEnvelope({})}>
                <Plus />
                {t('budget.add')}
              </Button>
            </div>
            {month.envelopes.length ? (
              <ul className="-m-1 grid grid-cols-2 content-start gap-2 p-1 sm:gap-2.5 lg:min-h-0 lg:overflow-y-auto xl:grid-cols-3">
                {byUrgency(month.envelopes).map((e) => (
                  <EnvelopeBox
                    key={e.categoryId}
                    envelope={e}
                    view={view}
                    held={held}
                    onOpen={() => setEnvelope({ editing: e.categoryId })}
                  />
                ))}
                {month.unbudgeted.map((u) => (
                  <UnbudgetedBox
                    key={u.categoryId}
                    category={view.categoryById.get(u.categoryId)}
                    spent={u.spent}
                    onAdd={() => setEnvelope({ preset: u.categoryId })}
                  />
                ))}
              </ul>
            ) : (
              <div className={cn(card, 'flex flex-col items-start gap-4 p-5')}>
                <p className="max-w-prose text-sm leading-relaxed text-ink-2">{t('budget.lead')}</p>
                {suggestBudgets(view.transactions, view.today).length > 0 ? (
                  <Button variant="primary" onClick={() => void suggest()}>
                    <Sparkles />
                    {t('budget.suggest')}
                  </Button>
                ) : (
                  <p className="text-sm text-ink-3">{t('budget.noHistory')}</p>
                )}
              </div>
            )}
          </section>

          <Goals
            goals={goals}
            held={held !== null}
            onAdd={() => setGoal('new')}
            onOpen={setGoal}
            onPut={
              savings && payFrom
                ? (state) =>
                    openNew({
                      kind: 'transfer',
                      accountId: payFrom.id,
                      toAccountId: savings.id,
                      goalId: state.goal.id,
                      amount: state.monthly ?? undefined,
                    })
                : undefined
            }
          />
        </div>
        {createPortal(
          <DragOverlay dropAnimation={null} className="pointer-events-none">
            {held && <HeldEnvelope categoryId={held} view={view} />}
          </DragOverlay>,
          document.body,
        )}
      </DndContext>

      <EnvelopeSheet
        open={envelope !== null}
        editing={envelope?.editing}
        preset={envelope?.preset}
        state={month.envelopes.find((e) => e.categoryId === envelope?.editing)}
        month={month.month}
        onClose={() => setEnvelope(null)}
        onMove={(from) => {
          setEnvelope(null);
          setMove({ from });
        }}
      />
      <MoveSheet move={move} envelopes={month.envelopes} onClose={() => setMove(null)} />
      <GoalMoveSheet
        move={toGoal}
        envelope={thisMonth.envelopes.find((e) => e.categoryId === toGoal?.from)}
        from={payFrom}
        to={savings}
        onClose={() => setToGoal(null)}
      />
      <PlanSheet open={plan} month={month} onClose={() => setPlan(false)} />
      <GoalSheet
        key={goal === 'new' ? 'new' : (goal?.id ?? 'closed')}
        goal={goal === 'new' ? undefined : (goal ?? undefined)}
        open={goal !== null}
        onClose={() => setGoal(null)}
      />
    </div>
  );
}

/** The answer in one sentence; the plan behind it opens from the button beside it. */
function Headline({
  month,
  view,
  current,
  onPlan,
}: {
  month: BudgetMonth;
  view: LedgerView;
  current: boolean;
  onPlan: () => void;
}) {
  const { t } = useTranslation();
  const left = month.budgeted - month.spent;
  const daysLeft = daysBetween(view.today, monthEnd(month.month));
  const overplanned = month.income > 0 && month.free < 0;
  return (
    <section
      data-tour="left"
      className={cn(card, 'flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-3')}
    >
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span className={cn('font-display text-2xl font-medium', left < 0 && 'text-loss')}>
          {month.envelopes.length ? (
            <MoneyText
              k={left >= 0 ? 'budget.leftAll' : 'budget.overAll'}
              amount={Math.abs(left)}
            />
          ) : (
            t('budget.noEnvelopes')
          )}
        </span>
        {current && daysLeft > 0 && (
          <span className="text-sm text-ink-3">{t('budget.daysLeft', { count: daysLeft })}</span>
        )}
      </p>
      <Button
        variant="ghost"
        size="sm"
        className={cn('-mr-2 h-10 max-sm:-ml-3', overplanned && 'text-loss hover:text-loss')}
        onClick={onPlan}
      >
        {overplanned && <TriangleAlert />}
        <span>
          {month.income <= 0 ? (
            t('budget.plan')
          ) : overplanned ? (
            <MoneyText k="budget.over" amount={-month.free} />
          ) : (
            <MoneyText k="budget.freeLine" amount={month.free} strong />
          )}
        </span>
        <ChevronRight />
      </Button>
    </section>
  );
}

function HeldEnvelope({ categoryId, view }: { categoryId: Id; view: LedgerView }) {
  const { t } = useTranslation();
  const category = view.categoryById.get(categoryId);
  const name = useCategoryLabel()(category);
  return (
    <span className="flex w-fit items-center gap-2.5 rounded-xl border border-rule bg-surface py-2 pr-4 pl-2 text-sm shadow-lift">
      <CategoryIcon icon={category?.icon} className="size-8" />
      <span>
        <span className="block font-medium">{name}</span>
        <span className="block text-[0.8125rem] text-ink-3">{t('budget.heldHint')}</span>
      </span>
    </span>
  );
}
