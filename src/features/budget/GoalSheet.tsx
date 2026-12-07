import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { newId, useLedger, useLedgerActions } from '@/data/queries';
import { addDaysIso } from '@/domain/dates';
import { amountToInput, parseAmount } from '@/domain/money';
import { evenParts, monthsUntil } from '@/domain/goals';
import { expandSeries, shiftMonths } from '@/domain/series';
import type { Goal, Minor, Transaction } from '@/domain/types';
import { Button } from '@/ui/Button';
import { Field, Input, Select } from '@/ui/Field';
import { monthTitle, shortDate, useIntlLocale, useMoney } from '@/ui/format';
import { Sheet } from '@/ui/Sheet';

export function GoalSheet({
  goal,
  open,
  onClose,
}: {
  goal?: Goal;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={t(goal ? 'budget.goalEdit' : 'budget.goalNew')}
    >
      {open && <GoalForm goal={goal} onDone={onClose} />}
    </Sheet>
  );
}

function GoalForm({ goal, onDone }: { goal?: Goal; onDone: () => void }) {
  const { t, i18n } = useTranslation();
  const { view } = useLedger();
  const actions = useLedgerActions();
  const money = useMoney();
  const locale = useIntlLocale();
  const accounts = (view?.accounts ?? []).filter((a) => !a.archived);
  const savings = accounts.filter((a) => a.kind === 'savings');
  const payable = accounts.filter((a) => a.kind === 'bank' || a.kind === 'cash');
  const [name, setName] = useState(goal?.name ?? '');
  const [targetText, setTargetText] = useState(() =>
    goal ? amountToInput(goal.target, i18n.language) : '',
  );
  const [due, setDue] = useState<string>(goal?.due ?? '');
  const [auto, setAuto] = useState(!goal && savings.length > 0);
  const [from, setFrom] = useState(
    () => (payable.find((a) => a.kind === 'bank') ?? payable[0])?.id ?? '',
  );
  const [to, setTo] = useState(savings[0]?.id ?? '');
  const [touched, setTouched] = useState(false);
  if (!view) return null;

  const target = parseAmount(targetText);
  const targetInvalid = target === null || target <= 0;
  const today = view.today;
  const dueValid = due !== '' && due > today;
  // The plan: monthly transfers from next month until the due date that add up to the target
  // exactly. A goal due sooner than a month gets a single transfer on its due day.
  const nextMonth = shiftMonths(today, 1);
  const first = dueValid && due < nextMonth ? due : nextMonth;
  const parts = !targetInvalid && dueValid ? evenParts(target, monthsUntil(first, due)) : [];
  const count = parts.length;
  const monthly: Minor = parts[0] ?? 0;
  const lastPart: Minor = parts[count - 1] ?? 0;
  const plan = !goal && auto && count > 0 && monthly > 0 && Boolean(from) && Boolean(to);
  const accountName = (id: string) => view.accountById.get(id)?.name ?? '';

  const save = async () => {
    setTouched(true);
    if (!name.trim() || targetInvalid) return;
    const stamp = new Date().toISOString();
    const saved: Goal = {
      id: goal?.id ?? newId(),
      name: name.trim(),
      target,
      createdAt: goal?.createdAt ?? stamp,
    };
    if (due) saved.due = due;
    const before = view.goals;
    const next = goal ? before.map((g) => (g.id === goal.id ? saved : g)) : [...before, saved];
    await actions.patchMeta({ goals: next });
    let planned: Transaction[] = [];
    if (plan) {
      const base: Transaction = {
        id: newId(),
        kind: 'transfer',
        amount: monthly,
        accountId: from,
        toAccountId: to,
        date: first,
        status: 'planned',
        note: saved.name,
        goalId: saved.id,
        createdAt: stamp,
        updatedAt: stamp,
      };
      planned = expandSeries(base, 'monthly', count, today, newId).map((tx, i) => ({
        ...tx,
        amount: parts[i] ?? tx.amount,
      }));
      await actions.saveTransactions(planned);
    }
    toast(
      planned.length
        ? `${t('budget.goalSaved', { name: saved.name })} · ${t('budget.goalPlanned', { count: planned.length })}`
        : t('budget.goalSaved', { name: saved.name }),
      {
        action: {
          label: t('tx.undo'),
          // Only this goal goes back to how it was; goals changed after it stay.
          onClick: () => {
            void actions.patchMeta(({ goals: latest = [] }) => ({
              goals: goal
                ? latest.map((g) => (g.id === goal.id ? goal : g))
                : latest.filter((g) => g.id !== saved.id),
            }));
            if (planned.length) void actions.deleteTransactions(planned.map((tx) => tx.id));
          },
        },
      },
    );
    onDone();
  };

  const remove = async () => {
    if (!goal) return;
    const before = view.goals;
    const index = before.findIndex((g) => g.id === goal.id);
    const planned = view.transactions.filter(
      (tx) => tx.goalId === goal.id && tx.status === 'planned',
    );
    await actions.patchMeta({ goals: before.filter((g) => g.id !== goal.id) });
    const removed = planned.length
      ? await actions.deleteTransactions(planned.map((tx) => tx.id))
      : [];
    toast(t('budget.goalDeleted', { name: goal.name }), {
      action: {
        label: t('tx.undo'),
        onClick: () => {
          void actions.patchMeta(({ goals: latest = [] }) => ({
            goals: latest.some((g) => g.id === goal.id)
              ? latest
              : [...latest.slice(0, index), goal, ...latest.slice(index)],
          }));
          if (removed.length) void actions.restoreTransactions(removed);
        },
      },
    });
    onDone();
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
        label={t('budget.goalName')}
        error={touched && !name.trim() ? t('budget.goalName') : undefined}
      >
        {(id) => (
          <Input
            id={id}
            value={name}
            maxLength={60}
            autoFocus={!goal}
            placeholder={t('budget.goalNamePlaceholder')}
            onChange={(e) => setName(e.target.value)}
          />
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={t('budget.goalTarget')}
          error={touched && targetInvalid ? t('tx.amountInvalid') : undefined}
        >
          {(id) => (
            <Input
              id={id}
              inputMode="decimal"
              className="amount"
              value={targetText}
              placeholder="0"
              onChange={(e) => setTargetText(e.target.value)}
            />
          )}
        </Field>
        <Field label={t('budget.goalDue')}>
          {(id) => (
            <Input
              id={id}
              type="date"
              lang={locale}
              min={addDaysIso(today, 1)}
              value={due}
              onChange={(e) => setDue(e.target.value)}
            />
          )}
        </Field>
      </div>

      {!goal &&
        (savings.length ? (
          <fieldset className="flex flex-col gap-4 rounded-xl bg-sunken p-4">
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={auto}
                onChange={(e) => setAuto(e.target.checked)}
                className="size-5 accent-[var(--pen)]"
              />
              <span className="text-[0.9375rem] font-medium">{t('budget.goalAuto')}</span>
            </label>
            {auto && (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t('budget.goalFrom')}>
                    {(id) => (
                      <Select id={id} value={from} onChange={(e) => setFrom(e.target.value)}>
                        {payable.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                  <Field label={t('budget.goalTo')}>
                    {(id) => (
                      <Select id={id} value={to} onChange={(e) => setTo(e.target.value)}>
                        {savings.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                </div>
                <p className="text-sm text-ink-2">
                  {plan ? (
                    <span className="amount">
                      {count === 1
                        ? t('budget.goalAutoOnce', {
                            amount: money(monthly),
                            date: shortDate(first, locale),
                            from: accountName(from),
                            to: accountName(to),
                          })
                        : t('budget.goalAutoPreview', {
                            amount: money(monthly),
                            n: count,
                            from: accountName(from),
                            to: accountName(to),
                            first: monthTitle(first, locale),
                            last: monthTitle(shiftMonths(first, count - 1), locale),
                          })}
                      {lastPart !== monthly &&
                        ` · ${t('budget.goalAutoLast', { amount: money(lastPart) })}`}
                    </span>
                  ) : (
                    t('budget.goalAutoNeedsDue')
                  )}
                </p>
              </>
            )}
          </fieldset>
        ) : (
          <p className="rounded-xl bg-sunken px-4 py-3 text-sm text-ink-2">
            {t('budget.goalNoSavings')}
          </p>
        ))}

      {goal && <p className="-mt-2 text-sm text-ink-3">{t('budget.goalDeleteHint')}</p>}
      <div className="flex flex-wrap items-center gap-3 pt-1">
        {goal && (
          <Button variant="danger" onClick={() => void remove()}>
            <Trash2 />
            {t('budget.goalDelete')}
          </Button>
        )}
        <Button type="submit" variant="primary" className="ml-auto min-w-32">
          {t('tx.save')}
        </Button>
      </div>
    </form>
  );
}
