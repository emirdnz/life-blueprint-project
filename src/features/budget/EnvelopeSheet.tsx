import { ArrowLeftRight, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useLedger, useLedgerActions } from '@/data/queries';
import { moveBetween, suggestAmount, type Envelope } from '@/domain/budget';
import { monthStart } from '@/domain/dates';
import { amountToInput, parseAmount } from '@/domain/money';
import type { Budget, Id, IsoDate } from '@/domain/types';
import { Amount } from '@/ui/Amount';
import { Button } from '@/ui/Button';
import { Field, Input, Select } from '@/ui/Field';
import {
  shortDate,
  useCategoryLabel,
  useIntlLocale,
  useMoney,
  useTransactionTitle,
} from '@/ui/format';
import { Sheet } from '@/ui/Sheet';
import { MoneyText } from './MoneyText';

/** Add an envelope (optionally for a given category) or change / remove an existing one. */
export function EnvelopeSheet({
  open,
  editing,
  preset,
  state,
  month,
  onClose,
  onMove,
}: {
  open: boolean;
  /** The category whose envelope is being changed. */
  editing?: Id;
  /** A new envelope for this category. */
  preset?: Id;
  /** How the envelope being changed stands in the month on screen. */
  state?: Envelope;
  month: IsoDate;
  onClose: () => void;
  onMove?: (from: Id) => void;
}) {
  const { t } = useTranslation();
  const { view } = useLedger();
  const categoryLabel = useCategoryLabel();
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={editing ? categoryLabel(view?.categoryById.get(editing)) : t('budget.newTitle')}
    >
      {state && <EnvelopeDetail envelope={state} month={month} />}
      {open && <EnvelopeForm editing={editing} preset={preset} onDone={onClose} onMove={onMove} />}
    </Sheet>
  );
}

/** What went out of it this month — the numbers the box on the screen leaves out. */
function EnvelopeDetail({ envelope, month }: { envelope: Envelope; month: IsoDate }) {
  const { view } = useLedger();
  const { t } = useTranslation();
  const locale = useIntlLocale();
  const title = useTransactionTitle();
  if (!view) return null;
  const entries = view.transactions
    .filter(
      (tx) =>
        tx.kind === 'expense' &&
        tx.categoryId === envelope.categoryId &&
        monthStart(tx.date) === month,
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  return (
    <div className="mb-6 rounded-xl bg-sunken px-4 py-3">
      <p className="text-sm leading-relaxed text-ink-2">
        <MoneyText k="budget.detail" amount={envelope.spent} strong />{' '}
        {envelope.planned > 0 && (
          <MoneyText k="budget.detailPlanned" amount={envelope.planned} strong />
        )}{' '}
        {envelope.status === 'fast' && (
          <MoneyText
            k="budget.detailUsual"
            amount={Math.round((envelope.limit * envelope.share) / 100) * 100}
            strong
          />
        )}
      </p>
      {entries.length > 0 && (
        <ul className="mt-2 border-t border-rule pt-1.5">
          {entries.slice(0, 5).map((tx) => (
            <li key={tx.id} className="flex items-baseline gap-3 py-1 text-sm">
              <span className="w-14 shrink-0 text-ink-3">{shortDate(tx.date, locale)}</span>
              <span className="min-w-0 flex-1 truncate">{title(tx)}</span>
              {tx.status === 'planned' && (
                <span className="text-xs text-pen">{t('tx.plannedBadge')}</span>
              )}
              <Amount value={tx.amount} className="font-medium" />
            </li>
          ))}
          {entries.length > 5 && (
            <li className="pt-1 text-sm text-ink-3">
              {t('budget.detailMore', { count: entries.length - 5 })}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

function EnvelopeForm({
  editing,
  preset,
  onDone,
  onMove,
}: {
  editing?: Id;
  preset?: Id;
  onDone: () => void;
  onMove?: (from: Id) => void;
}) {
  const { t, i18n } = useTranslation();
  const { view } = useLedger();
  const actions = useLedgerActions();
  const categoryLabel = useCategoryLabel();
  const budgets = view?.budgets ?? [];
  const current = budgets.find((b) => b.categoryId === editing);
  const taken = new Set(budgets.map((b) => b.categoryId));
  const choices = (view?.categories ?? []).filter(
    (c) => c.kind === 'expense' && !c.archived && (!taken.has(c.id) || c.id === editing),
  );
  const [categoryId, setCategoryId] = useState<Id>(editing ?? preset ?? choices[0]?.id ?? '');
  const usual = view ? suggestAmount(view.transactions, categoryId, view.today) : 0;
  const [amountText, setAmountText] = useState(() =>
    current
      ? amountToInput(current.amount, i18n.language)
      : usual > 0
        ? amountToInput(usual, i18n.language)
        : '',
  );
  const [touched, setTouched] = useState(false);
  if (!view) return null;

  const amount = parseAmount(amountText);
  const invalid = amount === null || amount <= 0;
  const name = categoryLabel(view.categoryById.get(categoryId));

  const save = async () => {
    setTouched(true);
    if (invalid || !categoryId) return;
    const next: Budget[] = current
      ? budgets.map((b) => (b.categoryId === editing ? { categoryId, amount } : b))
      : [...budgets, { categoryId, amount }];
    await actions.patchMeta({ budgets: next });
    // Undo puts back only this envelope; changes made after it stay.
    const undo = () =>
      void actions.patchMeta(({ budgets: latest = [] }) => ({
        budgets: current
          ? latest.map((b) => (b.categoryId === categoryId ? current : b))
          : latest.filter((b) => b.categoryId !== categoryId),
      }));
    toast(t('budget.saved', { name }), { action: { label: t('tx.undo'), onClick: undo } });
    onDone();
  };

  const remove = async () => {
    if (!current) return;
    const index = budgets.findIndex((b) => b.categoryId === current.categoryId);
    await actions.patchMeta({ budgets: budgets.filter((b) => b.categoryId !== editing) });
    const undo = () =>
      void actions.patchMeta(({ budgets: latest = [] }) => ({
        budgets: latest.some((b) => b.categoryId === current.categoryId)
          ? latest
          : [...latest.slice(0, index), current, ...latest.slice(index)],
      }));
    toast(t('budget.removed', { name }), { action: { label: t('tx.undo'), onClick: undo } });
    onDone();
  };

  if (!choices.length) return <p className="text-ink-2">{t('budget.noCategory')}</p>;

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      {!editing && (
        <Field label={t('budget.category')}>
          {(id) => (
            <Select
              id={id}
              value={categoryId}
              onChange={(e) => {
                const next = e.target.value;
                setCategoryId(next);
                const suggestion = suggestAmount(view.transactions, next, view.today);
                if (!current && suggestion > 0) {
                  setAmountText(amountToInput(suggestion, i18n.language));
                }
              }}
            >
              {choices.map((c) => (
                <option key={c.id} value={c.id}>
                  {categoryLabel(c)}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}
      <Field
        label={t('budget.limit')}
        error={touched && invalid ? t('tx.amountInvalid') : undefined}
      >
        {(id) => (
          <Input
            id={id}
            inputMode="decimal"
            autoFocus={!editing}
            className="amount h-14 font-display text-3xl"
            value={amountText}
            placeholder="0"
            onChange={(e) => setAmountText(e.target.value)}
          />
        )}
      </Field>
      {usual > 0 && (
        <p className="-mt-3 flex flex-wrap items-center gap-x-3 text-sm text-ink-3">
          <span>
            <MoneyText k="budget.usual" amount={usual} strong />
          </span>
          {amount !== usual && (
            <button
              type="button"
              className="font-medium text-pen hover:underline"
              onClick={() => setAmountText(amountToInput(usual, i18n.language))}
            >
              {t('budget.useUsual')}
            </button>
          )}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3 pt-1">
        {current && (
          <Button variant="danger" onClick={() => void remove()}>
            <Trash2 />
            {t('budget.remove')}
          </Button>
        )}
        {current && onMove && budgets.length > 1 && (
          <Button variant="ghost" onClick={() => onMove(current.categoryId)}>
            <ArrowLeftRight />
            {t('budget.moveAction')}
          </Button>
        )}
        <Button type="submit" variant="primary" className="ml-auto min-w-32">
          {t('tx.save')}
        </Button>
      </div>
    </form>
  );
}

/** Move part of one envelope's limit to another — what dropping one envelope on another opens. */
export function MoveSheet({
  move,
  envelopes,
  onClose,
}: {
  move: { from: Id; to?: Id } | null;
  envelopes: readonly Envelope[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet
      open={move !== null}
      onOpenChange={(next) => !next && onClose()}
      title={t('budget.moveTitle')}
    >
      {move && (
        <MoveForm
          key={`${move.from}>${move.to ?? ''}`}
          move={move}
          envelopes={envelopes}
          onDone={onClose}
        />
      )}
    </Sheet>
  );
}

function MoveForm({
  move,
  envelopes,
  onDone,
}: {
  move: { from: Id; to?: Id };
  envelopes: readonly Envelope[];
  onDone: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { view } = useLedger();
  const actions = useLedgerActions();
  const money = useMoney();
  const categoryLabel = useCategoryLabel();
  const others = envelopes.filter((e) => e.categoryId !== move.from);
  const [to, setTo] = useState<Id>(move.to ?? others[0]?.categoryId ?? '');
  const source = envelopes.find((e) => e.categoryId === move.from);
  const target = envelopes.find((e) => e.categoryId === to);
  // Suggest what the source can spare, or just what the target is short of. Money already promised
  // to a planned payment counts as gone in both.
  const spare = source ? Math.max(0, source.left - source.planned) : 0;
  const short = target ? Math.max(0, target.planned - target.left) : 0;
  const suggested = short > 0 ? Math.min(spare, short) : spare;
  const [amountText, setAmountText] = useState(() =>
    suggested > 0 ? amountToInput(suggested, i18n.language) : '',
  );
  const [touched, setTouched] = useState(false);
  if (!view || !source) return null;

  const amount = parseAmount(amountText);
  const invalid = amount === null || amount <= 0 || amount > source.limit;
  const label = (id: Id) => categoryLabel(view.categoryById.get(id));

  const save = async () => {
    setTouched(true);
    if (invalid || !to) return;
    await actions.patchMeta({ budgets: moveBetween(view.budgets, move.from, to, amount) });
    // Undo moves the same amount back, whatever else changed in the meantime.
    const undo = () =>
      void actions.patchMeta(({ budgets: latest = [] }) => ({
        budgets: moveBetween(latest, to, move.from, amount),
      }));
    toast(t('budget.moved', { amount: money(amount), from: label(move.from), to: label(to) }), {
      action: { label: t('tx.undo'), onClick: undo },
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
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('budget.moveFrom')}>
          {(id) => <Input id={id} value={label(move.from)} readOnly className="text-ink-2" />}
        </Field>
        <Field label={t('budget.moveTo')}>
          {(id) => (
            <Select id={id} value={to} onChange={(e) => setTo(e.target.value)}>
              {others.map((e) => (
                <option key={e.categoryId} value={e.categoryId}>
                  {label(e.categoryId)}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <Field
        label={t('tx.amount')}
        hint={t('budget.moveNote')}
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
        <MoneyText k="budget.moveAvailable" amount={spare} name={label(move.from)} strong />
      </p>
      <Button type="submit" variant="primary" className="ml-auto min-w-32">
        {t('tx.save')}
      </Button>
    </form>
  );
}
