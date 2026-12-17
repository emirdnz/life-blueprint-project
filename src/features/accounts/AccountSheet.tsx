import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { newId, useLedger, useLedgerActions } from '@/data/queries';
import { todayIso } from '@/domain/dates';
import {
  isInstalment,
  planOf,
  principalOf,
  splitDebt,
  sumPrincipal,
  type DebtSide,
} from '@/domain/debtPlan';
import { nextDueDate } from '@/domain/forecast';
import { amountToInput, parseAmount } from '@/domain/money';
import { interestOf } from '@/domain/postpone';
import { expandSeries, SERIES_LIMIT, shiftMonths } from '@/domain/series';
import type { Account, AccountKind, Minor, Transaction } from '@/domain/types';
import { AmountInput } from '@/ui/AmountInput';
import { Button } from '@/ui/Button';
import { Field, Input, Select } from '@/ui/Field';
import { monthTitle, useIntlLocale, useMoney } from '@/ui/format';
import { Segmented } from '@/ui/Segmented';
import { Sheet, sheetActions } from '@/ui/Sheet';
import { Switch } from '@/ui/Switch';
import { useUndoToast } from '@/ui/useUndoToast';

/** A card or a loan is money owed: it is typed as a plain number and kept below zero. */
const isDebt = (kind: AccountKind) => kind === 'card' || kind === 'loan';
/** A loan is always paid in instalments; a card or a person only when the person says so. */
const maySplit = (kind: AccountKind) => kind === 'card' || kind === 'person';

export function AccountSheet({
  account,
  open,
  onClose,
  nextOrder,
  defaultKind,
}: {
  account?: Account;
  open: boolean;
  onClose: () => void;
  nextOrder: number;
  /** The kind a new account starts with; the debts screen starts with a card. */
  defaultKind?: AccountKind;
}) {
  const { t, i18n } = useTranslation();
  const actions = useLedgerActions();
  const { view } = useLedger();
  const money = useMoney();
  const locale = useIntlLocale();
  const undoToast = useUndoToast();
  const today = view?.today ?? todayIso();
  const [name, setName] = useState(account?.name ?? '');
  const [kind, setKind] = useState<AccountKind>(account?.kind ?? defaultKind ?? 'bank');
  /** The opening balance as the field shows it: a debt without a minus, money left on a card with a plus. */
  const openingText = (value: Minor, of: AccountKind) => {
    if (of === 'person') return amountToInput(Math.abs(value), i18n.language);
    if (!isDebt(of)) return amountToInput(value, i18n.language);
    return (value > 0 ? '+' : '') + amountToInput(Math.abs(value), i18n.language);
  };
  const [opening, setOpening] = useState(
    account ? openingText(account.openingBalance, account.kind) : '',
  );
  /** Person accounts: who owes whom. */
  const [owing, setOwing] = useState<DebtSide>(() => {
    if (!account) return 'me';
    return (account.openingBalance || (view?.balances.get(account.id) ?? 0)) > 0 ? 'them' : 'me';
  });
  const typedOpening = (): Minor | null => {
    const amount = parseAmount(opening);
    if (amount === null || (!isDebt(kind) && kind !== 'person')) return amount;
    const ahead = kind === 'person' ? owing === 'them' : opening.trim().startsWith('+');
    return ahead ? Math.abs(amount) : 0 - Math.abs(amount);
  };
  const [archived, setArchived] = useState(account?.archived ?? false);
  const [dueDay, setDueDay] = useState(account?.dueDay ? String(account.dueDay) : '');
  const dueDayValue = Number.parseInt(dueDay, 10);
  const [touched, setTouched] = useState(false);
  // The instalments still to pay on an existing debt; editing the plan rebuilds them.
  const planned = account ? planOf(account, view?.transactions ?? []) : [];
  const firstPlanned = planned[0];
  const lastPlanned = planned.at(-1);
  /** The account on the other end of the plan: it pays, or gets the money a person pays back. */
  const plannedWith =
    firstPlanned?.accountId === account?.id ? firstPlanned?.toAccountId : firstPlanned?.accountId;
  const [split, setSplit] = useState(planned.length > 0);
  const inParts = kind === 'loan' || (maySplit(kind) && split);
  // A debt that is already half paid: what is left, as monthly payments from today on.
  const [instalment, setInstalment] = useState(() =>
    lastPlanned ? amountToInput(principalOf(lastPlanned), i18n.language) : '',
  );
  const [left, setLeft] = useState(() => (planned.length ? String(planned.length) : ''));
  const [typedDue, setTypedDue] = useState(firstPlanned?.date);
  const nextDue =
    typedDue ??
    (kind === 'card' && dueDayValue >= 1 && dueDayValue <= 31
      ? nextDueDate(dueDayValue, today)
      : shiftMonths(today, 1));
  const payable = (view?.accounts ?? []).filter(
    (a) =>
      a.id !== account?.id &&
      (a.id === plannedWith ||
        (!a.archived &&
          (a.kind === 'bank' || a.kind === 'cash' || (kind === 'loan' && a.kind === 'card')))),
  );
  const [chosenPay, setPayFrom] = useState(plannedWith);
  const payFrom =
    (
      payable.find((a) => a.id === chosenPay) ??
      payable.find((a) => a.kind === 'bank') ??
      payable[0]
    )?.id ?? '';
  // Money already moved on the account since it opened (paid instalments and the like).
  const moved = account
    ? (view?.balances.get(account.id) ?? account.openingBalance) - account.openingBalance
    : 0;
  const typedValue = opening.trim() ? typedOpening() : null;
  const balanceNow = (typedValue ?? 0) + moved;
  const side: DebtSide =
    kind !== 'person' ? 'me' : balanceNow > 0 ? 'them' : balanceNow < 0 ? 'me' : owing;
  const sign = side === 'them' ? 1 : -1;
  /** What is owed today, whoever owes it. */
  const owedNow = Math.max(0, sign * balanceNow);

  const instalmentValue = instalment.trim() ? parseAmount(instalment) : null;
  const leftCount = Math.min(SERIES_LIMIT, Number.parseInt(left, 10) || 0);
  const samePayments =
    lastPlanned !== undefined &&
    principalOf(lastPlanned) === instalmentValue &&
    planned.length === leftCount;
  // Without a monthly amount the debt itself is divided; a loan needs the amount the bank gave.
  // Parts of a divided debt differ by a few cents, so unless they change their own sum is kept.
  const typedTotal =
    kind !== 'loan' && samePayments
      ? sumPrincipal(planned)
      : instalment.trim()
        ? Math.max(0, instalmentValue ?? 0) * leftCount
        : kind !== 'loan' && leftCount >= 1
          ? owedNow
          : 0;
  const plan = inParts && typedTotal > 0 && Boolean(payFrom) && Boolean(nextDue);
  // An existing plan is rebuilt only when something in it changed.
  const planChanged =
    plan &&
    (!firstPlanned ||
      !samePayments ||
      firstPlanned.date !== nextDue ||
      plannedWith !== payFrom ||
      (firstPlanned.accountId === account?.id) !== (side === 'them') ||
      (kind !== 'loan' && !planned.every(isInstalment)));
  const planTotal = planChanged ? typedTotal : sumPrincipal(planned);
  // Until the person types an opening balance, a new or changed plan sets it: what is left to pay
  // is the plan's total. Without this, turning an account into a loan kept its old "0". A card or a
  // person can owe more than the plan covers, so there the debt only ever goes up to it.
  const [openingTyped, setOpeningTyped] = useState(false);
  const autoOpening =
    plan && !openingTyped && (!account || planChanged) && (kind === 'loan' || planTotal > owedNow);
  const openingValue = autoOpening
    ? sign * planTotal - moved
    : opening.trim()
      ? typedValue
      : plan && !account
        ? sign * planTotal
        : 0;
  const debtNow = openingValue === null ? planTotal : Math.max(0, sign * (openingValue + moved));
  const planTooBig = plan && kind !== 'loan' && openingTyped && planTotal > debtNow;
  const planMissing = maySplit(kind) && split && !plan;

  const save = async () => {
    setTouched(true);
    if (!name.trim() || openingValue === null || planMissing || planTooBig) return;
    const stamp = new Date().toISOString();
    const id = account?.id ?? newId();
    await actions.saveAccount({
      id,
      name: name.trim(),
      kind,
      openingBalance: openingValue,
      ...(kind === 'card' && dueDayValue >= 1 && dueDayValue <= 31 && { dueDay: dueDayValue }),
      order: account?.order ?? nextOrder,
      archived,
      createdAt: account?.createdAt ?? stamp,
      updatedAt: stamp,
    });
    let made: Transaction[] = [];
    let replaced: Transaction[] = [];
    const planDropped = maySplit(kind) && !split;
    if (planned.length && (planChanged || planDropped))
      replaced = await actions.deleteTransactions(planned.map((tx) => tx.id));
    if (planChanged) {
      const first: Transaction = {
        id: newId(),
        kind: 'transfer',
        amount: kind === 'loan' ? (instalmentValue ?? 0) : typedTotal,
        accountId: side === 'them' ? id : payFrom,
        toAccountId: side === 'them' ? payFrom : id,
        date: nextDue,
        status: 'planned',
        note: name.trim(),
        createdAt: stamp,
        updatedAt: stamp,
      };
      made =
        kind === 'loan'
          ? expandSeries(first, 'monthly', leftCount, today, newId)
          : splitDebt(first, leftCount, today, newId);
      // Interest the bank already asked for a late one is still to be paid, with the next one.
      const interest = replaced.reduce((sum, tx) => sum + interestOf(tx), 0);
      const [next] = made;
      if (interest > 0 && next)
        made[0] = { ...next, amount: next.amount + interest, postponed: { interest } };
      await actions.saveTransactions(made);
    }
    onClose();
    undoToast(t(account ? 'accounts.saved' : 'accounts.added', { name: name.trim() }), async () => {
      if (!account) return actions.deleteAccount(id);
      if (made.length) await actions.deleteTransactions(made.map((tx) => tx.id));
      if (replaced.length) await actions.restoreTransactions(replaced);
      return actions.saveAccount(account);
    });
  };

  const remove = async () => {
    if (!account) return;
    const removed = await actions.deleteAccount(account.id);
    onClose();
    if (removed) {
      toast(t('accounts.deleted', { name: account.name }), {
        action: { label: t('tx.undo'), onClick: () => void actions.restoreAccount(removed) },
      });
    }
  };

  const planFields = (
    <fieldset className="flex flex-col gap-4 rounded-xl bg-sunken p-4">
      <legend className="sr-only">{t(account ? 'accounts.planEdit' : 'accounts.planLead')}</legend>
      {maySplit(kind) ? (
        <label className="flex items-center justify-between gap-4">
          <span>
            <span className="block text-[0.9375rem] font-medium">{t('accounts.split')}</span>
            {split && (
              <span className="mt-1 block text-sm text-ink-3">
                {t(planned.length ? 'accounts.planEdit' : 'accounts.splitHint')}
              </span>
            )}
          </span>
          <Switch checked={split} onCheckedChange={setSplit} />
        </label>
      ) : (
        <p className="text-sm text-ink-2">
          {t(account ? 'accounts.planEdit' : 'accounts.planLead')}
        </p>
      )}
      {inParts && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={t('accounts.left')}
            error={touched && planMissing && leftCount < 1 ? t('accounts.leftMissing') : undefined}
          >
            {(fid) => (
              <Input
                id={fid}
                inputMode="numeric"
                value={left}
                placeholder="24"
                onChange={(e) => setLeft(e.target.value.replace(/\D/g, '').slice(0, 3))}
              />
            )}
          </Field>
          <Field
            label={t('accounts.instalment')}
            error={
              !touched
                ? undefined
                : instalment.trim() && instalmentValue === null
                  ? t('tx.amountInvalid')
                  : planMissing && leftCount >= 1 && typedTotal === 0
                    ? t('accounts.instalmentMissing')
                    : undefined
            }
          >
            {(fid) => (
              <AmountInput
                id={fid}
                value={instalment}
                // Left empty, the debt is divided: show what that comes to.
                placeholder={
                  kind !== 'loan' && leftCount >= 1 && owedNow > 0
                    ? amountToInput(Math.floor(owedNow / leftCount), i18n.language)
                    : '0'
                }
                onChange={setInstalment}
              />
            )}
          </Field>
          <Field label={t(side === 'them' ? 'accounts.nextCollect' : 'accounts.nextDue')}>
            {(fid) => (
              <Input
                id={fid}
                type="date"
                lang={locale}
                value={nextDue}
                onChange={(e) => setTypedDue(e.target.value)}
              />
            )}
          </Field>
          <Field
            label={t(side === 'them' ? 'accounts.payInto' : 'accounts.payFrom')}
            error={touched && planMissing && !payFrom ? t('accounts.payFromMissing') : undefined}
          >
            {(fid) => (
              <Select id={fid} value={payFrom} onChange={(e) => setPayFrom(e.target.value)}>
                {payable.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
      )}
      {plan && (
        <p className="amount text-sm text-ink-2">
          {kind === 'loan'
            ? t('accounts.planPreview', {
                debt: money(debtNow),
                n: leftCount,
                last: monthTitle(shiftMonths(nextDue, leftCount - 1), locale),
              })
            : t('accounts.splitPreview', {
                n: leftCount,
                amount: money(Math.floor(planTotal / leftCount)),
                total: money(planTotal),
                last: monthTitle(shiftMonths(nextDue, leftCount - 1), locale),
              })}
          {kind !== 'loan' && debtNow > planTotal && (
            <span className="block">
              {t(kind === 'card' ? 'accounts.splitRestCard' : 'accounts.splitRestPerson', {
                rest: money(debtNow - planTotal),
              })}
            </span>
          )}
        </p>
      )}
    </fieldset>
  );

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={t(account ? 'accounts.editTitle' : 'accounts.newTitle')}
    >
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Field
          label={t('accounts.name')}
          error={touched && !name.trim() ? t('accounts.name') : undefined}
        >
          {(id) => (
            <Input
              id={id}
              value={name}
              maxLength={80}
              autoFocus={!account}
              onChange={(e) => setName(e.target.value)}
            />
          )}
        </Field>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium text-ink-2">{t('accounts.kind')}</span>
          <Segmented
            label={t('accounts.kind')}
            value={kind}
            onChange={setKind}
            options={(['cash', 'bank', 'card', 'savings', 'loan', 'person'] as const).map((k) => ({
              value: k,
              label: t(`accounts.kinds.${k}`),
            }))}
            className="w-full overflow-x-auto"
            size="sm"
          />
        </div>
        {(kind === 'loan' || kind === 'person') && (
          <p className="-mt-2 text-sm text-ink-3">
            {t(kind === 'loan' ? 'accounts.loanKindHint' : 'accounts.personKindHint')}
          </p>
        )}
        {kind === 'loan' && planFields}
        {kind === 'card' && (
          <Field label={t('accounts.dueDay')} hint={t('accounts.dueDayHint')}>
            {(id) => (
              <Input
                id={id}
                inputMode="numeric"
                className="w-24"
                value={dueDay}
                placeholder="15"
                onChange={(e) => setDueDay(e.target.value.replace(/\D/g, '').slice(0, 2))}
              />
            )}
          </Field>
        )}
        {kind === 'person' && (
          <Segmented
            label={t('accounts.owing')}
            value={owing}
            onChange={setOwing}
            options={(['me', 'them'] as const).map((value) => ({
              value,
              label: t(`accounts.owings.${value}`),
            }))}
            className="w-full"
            size="sm"
          />
        )}
        <Field
          label={t(
            kind === 'person'
              ? 'accounts.openingPerson'
              : !isDebt(kind)
                ? 'accounts.opening'
                : account
                  ? 'accounts.openingDebtThen'
                  : 'accounts.openingDebt',
          )}
          hint={t(
            kind === 'loan' && !account
              ? 'accounts.openingLoanHint'
              : kind === 'person'
                ? 'accounts.openingPersonHint'
                : kind === 'card'
                  ? 'accounts.openingCardHint'
                  : kind === 'loan'
                    ? 'accounts.openingDebtHint'
                    : 'accounts.openingHint',
          )}
          error={
            touched && openingValue === null
              ? t('tx.amountInvalid')
              : planTooBig
                ? t('accounts.planTooBig', { total: money(planTotal) })
                : undefined
          }
        >
          {(id) => (
            <AmountInput
              id={id}
              value={autoOpening && account ? openingText(sign * planTotal - moved, kind) : opening}
              onChange={(text) => {
                setOpeningTyped(true);
                setOpening(text);
              }}
            />
          )}
        </Field>
        {maySplit(kind) && planFields}
        {account && (
          <label className="flex items-center justify-between gap-4 rounded-xl bg-sunken px-4 py-3">
            <span className="text-[0.9375rem] font-medium">{t('accounts.archive')}</span>
            <Switch checked={archived} onCheckedChange={setArchived} />
          </label>
        )}
        <div className={sheetActions}>
          {account && (
            <Button variant="danger" onClick={() => void remove()}>
              <Trash2 />
              {t('accounts.delete')}
            </Button>
          )}
          <Button type="submit" variant="primary" className="ml-auto min-w-32">
            {t('tx.save')}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
