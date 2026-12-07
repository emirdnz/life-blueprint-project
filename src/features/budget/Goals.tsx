import { useDroppable } from '@dnd-kit/core';
import { Check, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { GoalState } from '@/domain/goals';
import type { Goal } from '@/domain/types';
import { Amount } from '@/ui/Amount';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { useMoney } from '@/ui/format';
import { MoneyText } from './MoneyText';

/** What is being saved for. Drop an envelope on a goal to send what it can spare there. */
export function Goals({
  goals,
  held,
  onAdd,
  onOpen,
  onPut,
}: {
  goals: GoalState[];
  /** An envelope is being dragged. */
  held: boolean;
  onAdd: () => void;
  onOpen: (goal: Goal) => void;
  onPut?: (state: GoalState) => void;
}) {
  const { t } = useTranslation();
  return (
    <section
      data-tour="goals"
      aria-labelledby="goals-title"
      className="flex flex-col gap-2 lg:col-span-4 lg:min-h-0"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="goals-title" className="text-[0.9375rem] font-medium">
          {t('budget.goals')}
        </h2>
        <Button size="sm" onClick={onAdd}>
          <Plus />
          {t('budget.goalAdd')}
        </Button>
      </div>
      {goals.length ? (
        <ul className="-m-1 flex flex-col gap-2.5 p-1 lg:min-h-0 lg:overflow-y-auto">
          {goals.map((state) => (
            <GoalBox key={state.goal.id} state={state} held={held} onOpen={onOpen} onPut={onPut} />
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl border border-rule bg-surface p-5 text-sm leading-relaxed text-ink-2">
          {t('budget.goalLead')}
        </p>
      )}
    </section>
  );
}

function GoalBox({
  state,
  held,
  onOpen,
  onPut,
}: {
  state: GoalState;
  held: boolean;
  onOpen: (goal: Goal) => void;
  onPut?: (state: GoalState) => void;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const { goal } = state;
  const done = state.left === 0;
  const { setNodeRef, isOver } = useDroppable({ id: `goal:${goal.id}`, disabled: done });
  return (
    <li
      ref={setNodeRef}
      className={cn(
        'relative rounded-2xl border border-rule bg-surface transition-colors hover:border-ink-3',
        held && !done && 'border-dashed border-pen/60',
        isOver && 'border-solid border-pen bg-pen-soft',
      )}
    >
      <button
        type="button"
        onClick={() => onOpen(goal)}
        className="flex w-full flex-col rounded-2xl px-4 pt-3 pb-3.5 text-left"
      >
        <span className="w-full truncate pr-24 text-sm leading-7 font-medium">{goal.name}</span>
        <span className="mt-1.5 flex w-full items-baseline gap-1.5">
          {done ? (
            <span className="inline-flex items-center gap-1.5 font-display text-[1.6rem] leading-tight font-medium text-gain">
              <Check className="size-5" strokeWidth={2} />
              {t('budget.goalDone')}
            </span>
          ) : (
            <>
              <Amount
                value={state.left}
                className="font-display text-[1.6rem] leading-tight font-medium"
              />
              <span className="text-sm text-ink-3">{t('budget.wordLeft')}</span>
              <span className="ml-auto truncate text-xs text-ink-3">
                {state.onTrack
                  ? t('budget.goalOnTrack')
                  : state.monthly && <MoneyText k="budget.goalMonthly" amount={state.monthly} />}
              </span>
            </>
          )}
        </span>
        <span
          role="meter"
          aria-label={goal.name}
          aria-valuemin={0}
          aria-valuemax={goal.target}
          aria-valuenow={Math.min(Math.max(state.saved, 0), goal.target)}
          aria-valuetext={`${money(state.saved)} / ${money(goal.target)}`}
          className={cn(
            'relative mt-2 block h-2 w-full rounded-full',
            done ? 'bg-gain-soft' : 'bg-pen-soft',
          )}
        >
          <span
            className={cn(
              'absolute inset-y-0 left-0 rounded-full',
              done ? 'bg-gain' : 'bg-chart-pen',
            )}
            style={{ width: `${state.progress * 100}%` }}
          />
        </span>
      </button>
      {!done && onPut && (
        <Button
          variant="ghost"
          size="sm"
          className="absolute top-2 right-2 text-pen"
          aria-label={t('budget.goalPutTo', { name: goal.name })}
          onClick={() => onPut(state)}
        >
          {t('budget.goalPut')}
        </Button>
      )}
    </li>
  );
}
