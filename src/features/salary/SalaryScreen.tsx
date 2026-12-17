import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLedger, useLedgerActions, type LedgerView } from '@/data/queries';
import { isAdvance } from '@/domain/advances';
import { monthEnd, monthStart, todayIso } from '@/domain/dates';
import { amountToInput, parseAmount } from '@/domain/money';
import { earnings, nextPayday, workTotals } from '@/domain/salary';
import type { IsoDate, PayBasis, SalaryProfile } from '@/domain/types';
import { Amount } from '@/ui/Amount';
import { AmountInput } from '@/ui/AmountInput';
import { Button } from '@/ui/Button';
import { Field, Input } from '@/ui/Field';
import { formatNumber, longDate, shortDate, useIntlLocale, useTransactionTitle } from '@/ui/format';
import { Segmented } from '@/ui/Segmented';
import { MonthNav } from '@/ui/MonthNav';
import { useUndoToast } from '@/ui/useUndoToast';
import { ScreenTitle } from '../shell/ScreenTitle';

const PAY = /maaş|maas|salary/i;

/** Pay that came in this month: salary, advances and overtime, by category or as written. */
function received(view: LedgerView, from: IsoDate, to: IsoDate) {
  return view.transactions.filter((tx) => {
    if (tx.kind !== 'income' || tx.status !== 'done' || tx.date < from || tx.date > to)
      return false;
    const category = view.categoryById.get(tx.categoryId ?? '');
    return (
      category?.key === 'salary' ||
      category?.key === 'overtime' ||
      isAdvance(tx, category) ||
      PAY.test(tx.note)
    );
  });
}

export function SalaryScreen() {
  const { t } = useTranslation();
  const locale = useIntlLocale();
  const { view } = useLedger();
  const title = useTransactionTitle();
  const [month, setMonth] = useState(() => monthStart(view?.today ?? todayIso()));
  const [editing, setEditing] = useState(false);
  const summary = useMemo(() => {
    if (!view?.salary) return undefined;
    const from = monthStart(month);
    const to = monthEnd(month);
    const totals = workTotals(view.workDays, from, to);
    const pay = earnings(view.salary, totals);
    const paid = received(view, from, to);
    const paidSum = paid.reduce((sum, tx) => sum + tx.amount, 0);
    return { totals, pay, paid, paidSum };
  }, [view, month]);

  if (!view) return null;
  const profile = view.salary;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <ScreenTitle screen="salary">{t('salary.title')}</ScreenTitle>
          <p className="mt-1 text-sm text-ink-3">{t('salary.lead')}</p>
        </div>
        {profile && <MonthNav month={month} onChange={setMonth} />}
      </header>

      {!profile || editing ? (
        <section className="max-w-xl rounded-2xl border border-rule bg-surface p-5">
          <h2 className="font-medium">{profile ? t('salary.edit') : t('salary.setupTitle')}</h2>
          {!profile && <p className="mt-1 text-sm text-ink-3">{t('salary.setupLead')}</p>}
          <SalaryForm profile={profile} onDone={() => setEditing(false)} />
        </section>
      ) : (
        summary && (
          <>
            <section className="grid gap-3 sm:grid-cols-3">
              <Stat label={t('salary.earned')}>
                <Amount value={summary.pay.earned} className="font-display text-3xl" />
              </Stat>
              <Stat label={t('salary.received')}>
                <Amount value={summary.paidSum} tone="gain" className="font-display text-3xl" />
              </Stat>
              <Stat label={t('salary.left')}>
                <Amount
                  value={Math.max(0, summary.pay.earned - summary.paidSum)}
                  className="font-display text-3xl"
                />
              </Stat>
            </section>
            <p className="text-sm text-ink-3">
              {t('salary.nextPay', {
                date: longDate(nextPayday(profile.payday, view.today), locale),
              })}
            </p>

            <div className="grid gap-4 lg:grid-cols-2">
              <section className="rounded-2xl border border-rule bg-surface p-5">
                <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                  <Row label={t('salary.worked')}>{summary.totals.worked}</Row>
                  <Row label={t('salary.hours')}>{formatNumber(summary.totals.hours, locale)}</Row>
                  <Row label={t('salary.overtime')}>
                    {formatNumber(summary.totals.overtime, locale)}
                  </Row>
                  <Row label={t('salary.overtimePay')}>
                    <Amount value={summary.pay.overtimePay} />
                  </Row>
                  <Row label={t('salary.paidOff')}>{summary.totals.paidOff}</Row>
                  <Row label={t('salary.unpaid')}>{summary.totals.unpaid}</Row>
                </dl>
                <p className="mt-4 text-sm text-ink-3">{t('salary.logHint')}</p>
              </section>

              <section className="rounded-2xl border border-rule bg-surface p-5">
                <h2 className="font-medium">{t('salary.receivedList')}</h2>
                {summary.paid.length ? (
                  <ul className="mt-3 flex flex-col gap-2 text-sm">
                    {summary.paid.map((tx) => (
                      <li key={tx.id} className="flex items-center justify-between gap-3">
                        <span className="truncate">
                          <span className="text-ink-3">{shortDate(tx.date, locale)}</span>{' '}
                          {title(tx)}
                        </span>
                        <Amount value={tx.amount} tone="gain" />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm text-ink-3">{t('salary.receivedNone')}</p>
                )}
              </section>
            </div>
            <div>
              <Button onClick={() => setEditing(true)}>{t('salary.edit')}</Button>
            </div>
          </>
        )
      )}
    </div>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-rule bg-surface p-5">
      <p className="text-sm text-ink-3">{label}</p>
      <div className="mt-1">{children}</div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-ink-3">{label}</dt>
      <dd className="text-right font-medium tabular-nums">{children}</dd>
    </>
  );
}

const number = (raw: string): number | null => {
  const value = Number(raw.replace(',', '.'));
  return Number.isFinite(value) && value > 0 ? value : null;
};

function SalaryForm({ profile, onDone }: { profile?: SalaryProfile; onDone: () => void }) {
  const { t, i18n } = useTranslation();
  const actions = useLedgerActions();
  const undoToast = useUndoToast();
  const locale = useIntlLocale();
  const [basis, setBasis] = useState<PayBasis>(profile?.basis ?? 'monthly');
  const [rateText, setRateText] = useState(
    profile ? amountToInput(profile.rate, i18n.language) : '',
  );
  const [payday, setPayday] = useState(String(profile?.payday ?? 15));
  const [hours, setHours] = useState(formatNumber(profile?.dailyHours ?? 7.5, locale));
  const [overtime, setOvertime] = useState(formatNumber(profile?.overtimeRate ?? 1.5, locale));
  const [touched, setTouched] = useState(false);
  const rate = parseAmount(rateText);
  const day = Math.round(Number(payday));
  const dailyHours = number(hours);
  const overtimeRate = number(overtime);
  const valid =
    rate !== null &&
    rate > 0 &&
    day >= 1 &&
    day <= 31 &&
    dailyHours !== null &&
    overtimeRate !== null;

  const save = async () => {
    setTouched(true);
    if (!valid) return;
    await actions.patchMeta({
      salary: {
        basis,
        rate,
        payday: day,
        dailyHours,
        overtimeRate,
        updatedAt: new Date().toISOString(),
      },
    });
    undoToast(t('salary.saved'), () => actions.patchMeta(() => ({ salary: profile })));
    onDone();
  };

  return (
    <form
      className="mt-4 flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <Segmented
        label={t('salary.basis')}
        value={basis}
        onChange={setBasis}
        options={(['monthly', 'daily', 'hourly'] as const).map((value) => ({
          value,
          label: t(`salary.bases.${value}`),
        }))}
      />
      <Field
        label={t(`salary.rate.${basis}`)}
        error={touched && (rate === null || rate <= 0) ? t('tx.amountInvalid') : undefined}
      >
        {(id) => <AmountInput id={id} value={rateText} onChange={setRateText} />}
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t('salary.payday')}>
          {(id) => (
            <Input
              id={id}
              inputMode="numeric"
              value={payday}
              onChange={(e) => setPayday(e.target.value)}
            />
          )}
        </Field>
        <Field label={t('salary.dailyHours')}>
          {(id) => (
            <Input
              id={id}
              inputMode="decimal"
              value={hours}
              onChange={(e) => setHours(e.target.value)}
            />
          )}
        </Field>
        <Field label={t('salary.overtimeRate')}>
          {(id) => (
            <Input
              id={id}
              inputMode="decimal"
              value={overtime}
              onChange={(e) => setOvertime(e.target.value)}
            />
          )}
        </Field>
      </div>
      <div className="flex gap-2">
        {profile && (
          <Button type="button" onClick={onDone}>
            {t('common.cancel')}
          </Button>
        )}
        <Button type="submit" variant="primary" className="ml-auto min-w-32">
          {t('salary.save')}
        </Button>
      </div>
    </form>
  );
}
