import { Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { defaultAccountFor, newId, useLedger } from '@/data/queries';
import { FALLBACK_CATEGORY_ID } from '@/domain/categories';
import { amountToInput, parseAmount } from '@/domain/money';
import { expandSeries, laterInSeries, SERIES_LIMIT, type RepeatMode } from '@/domain/series';
import type { Id, IsoDate, Minor, Transaction, TransactionKind } from '@/domain/types';
import { Button } from '@/ui/Button';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { cn } from '@/ui/cn';
import { Field, Input, Select } from '@/ui/Field';
import { shortDate, useCategoryLabel, useIntlLocale, useMoney } from '@/ui/format';
import { Segmented } from '@/ui/Segmented';
import { Sheet, sheetActions } from '@/ui/Sheet';
import { useTransactionCommands } from './useTransactionCommands';

export interface Draft {
  kind: TransactionKind;
  amount: Minor;
  categoryId: Id;
  accountId: Id;
  toAccountId: Id;
  date: IsoDate;
  note: string;
  planned: boolean;
  goalId?: Id;
}

export function TransactionSheet({
  open,
  transaction,
  draft,
  onClose,
}: {
  open: boolean;
  transaction?: Transaction;
  draft?: Partial<Draft>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={t(transaction ? 'tx.editTitle' : 'tx.newTitle')}
      wide
    >
      {open && <TransactionForm transaction={transaction} draft={draft} onDone={onClose} />}
    </Sheet>
  );
}

function TransactionForm({
  transaction,
  draft,
  onDone,
}: {
  transaction?: Transaction;
  draft?: Partial<Draft>;
  onDone: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { view } = useLedger();
  const locale = useIntlLocale();
  const categoryLabel = useCategoryLabel();
  const money = useMoney();
  const { create, createSeries, update, updateMany, remove, removeMany, realizePart } =
    useTransactionCommands();

  const initial = useMemo(() => {
    const kind = transaction?.kind ?? draft?.kind ?? 'expense';
    const accounts = view?.accounts ?? [];
    const firstAccount = defaultAccountFor(kind, accounts)?.id ?? '';
    const other = accounts.find((a) => !a.archived && a.id !== firstAccount)?.id ?? '';
    // A goal deleted since this transfer was made is dropped, so saving does not write it back.
    const goalId = transaction?.goalId ?? draft?.goalId ?? '';
    const goalKnown = (view?.goals ?? []).some((g) => g.id === goalId);
    return {
      kind,
      amountText: transaction
        ? amountToInput(transaction.amount, i18n.language)
        : draft?.amount
          ? amountToInput(draft.amount, i18n.language)
          : '',
      categoryId: transaction?.categoryId ?? draft?.categoryId ?? '',
      accountId: transaction?.accountId ?? draft?.accountId ?? firstAccount,
      toAccountId: transaction?.toAccountId ?? draft?.toAccountId ?? other,
      date: transaction?.date ?? draft?.date ?? view?.today ?? '',
      note: transaction?.note ?? draft?.note ?? '',
      planned: transaction ? transaction.status === 'planned' : (draft?.planned ?? false),
      goalId: goalKnown ? goalId : '',
      partText: '',
      repeat: 'none' as RepeatMode,
      countText: '12',
      applyLater: false,
    };
  }, [transaction, draft, view, i18n.language]);

  const [form, setForm] = useState(initial);
  const [touched, setTouched] = useState(false);
  if (!view) return null;

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }));
  const amount = parseAmount(form.amountText);
  const amountError =
    touched && (amount === null || amount <= 0) ? t('tx.amountInvalid') : undefined;
  const sameAccount = form.kind === 'transfer' && form.accountId === form.toAccountId;
  const categories = view.categories.filter((c) => !c.archived && c.kind === form.kind);
  const accounts = view.accounts.filter(
    (a) => !a.archived || a.id === form.accountId || a.id === form.toAccountId,
  );
  const future = form.date > view.today;
  const repeatModes: RepeatMode[] =
    form.kind === 'expense'
      ? ['none', 'monthly', 'weekly', 'yearly', 'split']
      : ['none', 'monthly', 'weekly', 'yearly'];
  const count = Math.min(SERIES_LIMIT, Math.max(2, Number.parseInt(form.countText, 10) || 2));
  const later = transaction?.series ? laterInSeries(view.transactions, transaction) : [];
  const goals = view.goals;
  // Goals are reached by saving: the goal field is offered for a transfer into or out of savings.
  const savingsIds = new Set(view.accounts.filter((a) => a.kind === 'savings').map((a) => a.id));
  const forGoal =
    form.kind === 'transfer' &&
    (savingsIds.has(form.accountId) || savingsIds.has(form.toAccountId));
  // Only part of a planned entry happened: half the salary came in, part of a bill was paid.
  const part = parseAmount(form.partText);
  const canSplit = transaction?.status === 'planned' && !form.applyLater;
  const partValid = part !== null && part > 0 && amount !== null && part < amount;
  const laterCount = Math.max(0, later.length - 1);

  const build = (): Transaction => {
    const stamp = new Date().toISOString();
    return {
      id: transaction?.id ?? newId(),
      kind: form.kind,
      amount: amount ?? 0,
      accountId: form.accountId,
      toAccountId: form.kind === 'transfer' ? form.toAccountId : undefined,
      categoryId:
        form.kind === 'transfer' ? undefined : form.categoryId || FALLBACK_CATEGORY_ID[form.kind],
      date: form.date,
      status: form.planned || future ? 'planned' : 'done',
      note: form.note.trim(),
      series: transaction?.series,
      goalId: forGoal && form.goalId ? form.goalId : undefined,
      createdAt: transaction?.createdAt ?? stamp,
      updatedAt: stamp,
    };
  };
  const valid =
    amount !== null && amount > 0 && !sameAccount && Boolean(form.accountId) && Boolean(form.date);
  const preview =
    !transaction && valid && form.repeat !== 'none'
      ? expandSeries(build(), form.repeat, count, view.today, () => '')
      : [];

  const submit = async () => {
    setTouched(true);
    if (!valid) return;
    const tx = build();
    if (transaction && form.applyLater && laterCount > 0) {
      const rest = later.slice(1).map((t) => ({
        ...t,
        kind: tx.kind,
        amount: tx.amount,
        accountId: tx.accountId,
        toAccountId: tx.toAccountId,
        categoryId: tx.categoryId,
        note: tx.note,
        goalId: tx.goalId,
      }));
      await updateMany([tx, ...rest], later);
    } else if (transaction) await update(tx);
    else if (preview.length > 1)
      await createSeries(expandSeries(tx, form.repeat, count, view.today, newId));
    else await create(tx);
    onDone();
  };

  // The edits in the form (account, note…) apply to the part that happened and to the rest alike.
  const savePart = async () => {
    setTouched(true);
    if (!transaction || part === null || !partValid || !valid) return;
    await realizePart({ ...build(), status: 'planned' }, part, view.today, transaction);
    onDone();
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <Segmented
        label={t('tx.kinds.expense')}
        value={form.kind}
        onChange={(kind) =>
          setForm((f) => ({
            ...f,
            kind,
            categoryId: '',
            repeat: f.repeat === 'split' && kind !== 'expense' ? 'none' : f.repeat,
          }))
        }
        options={(['expense', 'income', 'transfer'] as const).map((k) => ({
          value: k,
          label: t(`tx.kinds.${k}`),
        }))}
        className="w-full"
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('tx.amount')} error={amountError}>
          {(id) => (
            <Input
              id={id}
              inputMode="decimal"
              autoFocus={!transaction}
              value={form.amountText}
              onChange={(e) => set('amountText', e.target.value)}
              placeholder="0"
              className="amount h-14 font-display text-3xl"
              aria-invalid={Boolean(amountError)}
            />
          )}
        </Field>
        <Field label={t('tx.date')}>
          {(id) => (
            <Input
              id={id}
              type="date"
              lang={locale}
              value={form.date}
              onChange={(e) => set('date', e.target.value)}
              required
              className="h-14"
            />
          )}
        </Field>
      </div>

      {form.kind !== 'transfer' ? (
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink-2">{t('tx.category')}</legend>
          <div className="flex flex-wrap gap-1.5">
            {categories.map((c) => {
              const active = form.categoryId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => set('categoryId', active ? '' : c.id)}
                  className={cn(
                    'flex h-10 items-center gap-1.5 rounded-full border pr-3 pl-1 text-sm transition-colors sm:h-9',
                    active
                      ? 'border-pen bg-pen-soft text-ink'
                      : 'border-rule text-ink-2 hover:border-ink-3',
                  )}
                >
                  <CategoryIcon
                    icon={c.icon}
                    income={c.kind === 'income'}
                    className="size-7 [&_svg]:size-4"
                  />
                  {categoryLabel(c)}
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t(form.kind === 'transfer' ? 'tx.fromAccount' : 'tx.account')}>
          {(id) => (
            <Select
              id={id}
              value={form.accountId}
              onChange={(e) => set('accountId', e.target.value)}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {form.kind === 'transfer' && (
          <Field label={t('tx.toAccount')} error={sameAccount ? t('tx.sameAccount') : undefined}>
            {(id) => (
              <Select
                id={id}
                value={form.toAccountId}
                onChange={(e) => set('toAccountId', e.target.value)}
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <Field
          label={t('tx.note')}
          className={form.kind === 'transfer' ? 'sm:col-span-2' : undefined}
        >
          {(id) => (
            <Input
              id={id}
              value={form.note}
              maxLength={200}
              onChange={(e) => set('note', e.target.value)}
              placeholder={t('tx.notePlaceholder')}
            />
          )}
        </Field>
      </div>

      {forGoal && goals.length > 0 && (
        <Field label={t('tx.goal')}>
          {(id) => (
            <Select id={id} value={form.goalId} onChange={(e) => set('goalId', e.target.value)}>
              <option value="">{t('tx.noGoal')}</option>
              {goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}

      <div className="grid items-end gap-4 sm:grid-cols-2">
        {!transaction && (
          <div className="flex flex-col gap-2">
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_6rem] [&>:only-child]:col-span-full">
              <Field label={t('tx.repeat')}>
                {(id) => (
                  <Select
                    id={id}
                    value={form.repeat}
                    onChange={(e) => set('repeat', e.target.value as RepeatMode)}
                  >
                    {repeatModes.map((m) => (
                      <option key={m} value={m}>
                        {t(`tx.repeats.${m}`)}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              {form.repeat !== 'none' && (
                <Field label={t(form.repeat === 'split' ? 'tx.parts' : 'tx.times')}>
                  {(id) => (
                    <Input
                      id={id}
                      inputMode="numeric"
                      value={form.countText}
                      onChange={(e) =>
                        set('countText', e.target.value.replace(/\D/g, '').slice(0, 3))
                      }
                      onBlur={() => set('countText', String(count))}
                    />
                  )}
                </Field>
              )}
            </div>
            {preview.length > 1 && (
              <p className="text-sm text-ink-3">
                {form.repeat === 'split' ? (
                  <span className="amount">
                    {t('tx.splitPreview', {
                      n: preview.length,
                      amount: money(preview[1]?.amount ?? 0),
                      first: shortDate(preview[0]?.date ?? form.date, locale),
                      last: `${shortDate(preview.at(-1)?.date ?? form.date, locale)} ${preview.at(-1)?.date.slice(0, 4) ?? ''}`,
                    })}
                  </span>
                ) : (
                  t('tx.seriesPreview', {
                    n: preview.length,
                    first: shortDate(preview[0]?.date ?? form.date, locale),
                    last: `${shortDate(preview.at(-1)?.date ?? form.date, locale)} ${preview.at(-1)?.date.slice(0, 4) ?? ''}`,
                  })
                )}
                {preview.some((p) => p.date <= view.today) &&
                preview.some((p) => p.date > view.today)
                  ? ` · ${t('tx.pastDone')}`
                  : ''}
              </p>
            )}
          </div>
        )}
        {transaction?.series && (
          <div className="flex flex-col gap-2 rounded-xl bg-sunken px-4 py-3">
            <p className="text-sm text-ink-2">
              {t('tx.seriesInfo', {
                index: transaction.series.index,
                total: transaction.series.count,
              })}
            </p>
            {laterCount > 0 && (
              <label className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={form.applyLater}
                  onChange={(e) => set('applyLater', e.target.checked)}
                  className="size-5 accent-[var(--pen)]"
                />
                <span className="text-[0.9375rem]">
                  {t('tx.applyLater', { count: laterCount })}
                </span>
              </label>
            )}
          </div>
        )}
        <label className="flex items-start gap-3 rounded-xl bg-sunken px-4 py-2.5 only:col-span-full">
          <input
            type="checkbox"
            checked={form.planned || future}
            disabled={future}
            onChange={(e) => set('planned', e.target.checked)}
            className="mt-0.5 size-5 accent-[var(--pen)]"
          />
          <span>
            <span className="block text-[0.9375rem] font-medium">{t('tx.planned')}</span>
            <span className="block text-sm text-ink-3">{t('tx.plannedHint')}</span>
          </span>
        </label>
      </div>

      {canSplit && (
        <div className="flex flex-col gap-2 rounded-xl border border-dashed border-rule px-4 py-2.5 sm:flex-row sm:items-center sm:gap-4">
          <span className="sm:w-1/2 sm:shrink-0">
            <span className="block text-[0.9375rem] font-medium">{t('tx.partial')}</span>
            <span className="block text-sm text-ink-3">{t('tx.partialHint')}</span>
          </span>
          <div className="flex items-center gap-2">
            <Input
              aria-label={t('tx.partial')}
              inputMode="decimal"
              className="amount"
              value={form.partText}
              placeholder="0"
              onChange={(e) => set('partText', e.target.value)}
              onKeyDown={(e) => {
                // Enter here records the part; it must not save the whole entry.
                if (e.key !== 'Enter') return;
                e.preventDefault();
                void savePart();
              }}
            />
            <Button
              variant="secondary"
              className="shrink-0"
              disabled={!partValid}
              onClick={() => void savePart()}
            >
              {t('tx.partialSave')}
            </Button>
          </div>
        </div>
      )}

      <div className={sheetActions}>
        {transaction && (
          <Button
            variant="danger"
            onClick={() => {
              void remove(transaction);
              onDone();
            }}
          >
            <Trash2 />
            {t('tx.delete')}
          </Button>
        )}
        {transaction && laterCount > 0 && (
          <Button
            variant="ghost"
            className="text-loss"
            onClick={() => {
              void removeMany(later);
              onDone();
            }}
          >
            {t('tx.deleteLater')}
          </Button>
        )}
        <Button type="submit" variant="primary" className="ml-auto min-w-32">
          {t('tx.save')}
        </Button>
      </div>
    </form>
  );
}
