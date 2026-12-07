import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { newId, useLedger, useLedgerActions } from '@/data/queries';
import type { Envelope } from '@/domain/budget';
import { amountToInput, parseAmount } from '@/domain/money';
import type { Account, Goal, Id, Minor } from '@/domain/types';
import { Button } from '@/ui/Button';
import { Field, Input } from '@/ui/Field';
import { useCategoryLabel, useMoney } from '@/ui/format';
import { Sheet } from '@/ui/Sheet';
import { MoneyText } from './MoneyText';

/** What dropping an envelope on a goal opens: how much of what it can spare goes into savings. */
export function GoalMoveSheet({
  move,
  envelope,
  from,
  to,
  onClose,
}: {
  move: { from: Id; goal: Goal } | null;
  envelope?: Envelope;
  from?: Account;
  to?: Account;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet
      open={move !== null}
      onOpenChange={(next) => !next && onClose()}
      title={t('budget.toGoalTitle', { goal: move?.goal.name ?? '' })}
    >
      {move && envelope && from && to && (
        <GoalMoveForm
          key={`${move.from}>${move.goal.id}`}
          goal={move.goal}
          envelope={envelope}
          from={from}
          to={to}
          onDone={onClose}
        />
      )}
    </Sheet>
  );
}

function GoalMoveForm({
  goal,
  envelope,
  from,
  to,
  onDone,
}: {
  goal: Goal;
  envelope: Envelope;
  from: Account;
  to: Account;
  onDone: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { view } = useLedger();
  const actions = useLedgerActions();
  const money = useMoney();
  const name = useCategoryLabel()(view?.categoryById.get(envelope.categoryId));
  // Money already promised to a planned payment is not spare.
  const spare = Math.max(0, envelope.left - envelope.planned);
  const [amountText, setAmountText] = useState(() =>
    spare > 0 ? amountToInput(spare, i18n.language) : '',
  );
  const [touched, setTouched] = useState(false);
  if (!view) return null;
  const amount = parseAmount(amountText);
  const invalid = amount === null || amount <= 0 || amount > envelope.limit;

  /** Takes `by` off the envelope's limit, or gives it back when below zero. */
  const shrink = (by: Minor) =>
    actions.patchMeta(({ budgets = [] }) => ({
      budgets: budgets.map((b) =>
        b.categoryId === envelope.categoryId ? { ...b, amount: Math.max(0, b.amount - by) } : b,
      ),
    }));

  const save = async () => {
    setTouched(true);
    if (invalid) return;
    const stamp = new Date().toISOString();
    const id = newId();
    onDone();
    await actions.saveTransaction({
      id,
      kind: 'transfer',
      amount,
      accountId: from.id,
      toAccountId: to.id,
      date: view.today,
      status: 'done',
      note: goal.name,
      goalId: goal.id,
      createdAt: stamp,
      updatedAt: stamp,
    });
    await shrink(amount);
    toast(t('budget.moved', { amount: money(amount), from: name, to: goal.name }), {
      action: {
        label: t('tx.undo'),
        onClick: () => void actions.deleteTransaction(id).then(() => shrink(-amount)),
      },
    });
  };

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <Field
        label={t('tx.amount')}
        hint={t('budget.toGoalNote', { envelope: name, from: from.name, to: to.name })}
        error={touched && invalid ? t('tx.amountInvalid') : undefined}
      >
        {(id) => (
          <Input
            id={id}
            inputMode="decimal"
            autoFocus
            className="amount h-14 font-display text-3xl"
            value={amountText}
            placeholder="0"
            onChange={(e) => setAmountText(e.target.value)}
          />
        )}
      </Field>
      <p className="-mt-2 text-sm text-ink-3">
        <MoneyText k="budget.moveAvailable" amount={spare} name={name} strong />
      </p>
      <Button type="submit" variant="primary" className="ml-auto min-w-32">
        {t('tx.save')}
      </Button>
    </form>
  );
}
