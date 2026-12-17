import NumberFlow from '@number-flow/react';
import { useMemo, type ReactNode, type Ref } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useLedger, type LedgerView } from '@/data/queries';
import { periodSummary, sumBalances } from '@/domain/balances';
import { addDaysIso, monthEnd, monthStart } from '@/domain/dates';
import { effectiveDate, project, safeToSpend } from '@/domain/forecast';
import { plansDueSoon, stepProgress } from '@/domain/journal';
import type { Account, Transaction } from '@/domain/types';
import { KIND_ICONS } from '@/ui/accountIcons';
import { Amount } from '@/ui/Amount';
import { cn } from '@/ui/cn';
import { longDate, nearDate, shortDate, useIntlLocale, useMoney } from '@/ui/format';
import { useMediaQuery, usePhone } from '@/ui/useMediaQuery';
import { useEditor } from '../transactions/editorContext';
import { QuickEntry } from '../transactions/QuickEntry';
import { TransactionDnd } from '../transactions/TransactionDnd';
import { useListDrop } from '../transactions/transactionDrag';
import { TransactionRow } from '../transactions/TransactionRow';
import { useDueLabel } from '../journal/dueLabel';
import { HelpButton } from '../tour/HelpButton';
import { Ribbon } from './Ribbon';

const amountTag = { a: <span className="amount font-medium text-ink" /> };
const card = 'rounded-2xl border border-rule bg-surface';
/** How many lines each card at the bottom shows; fewer in a low window, so the page still fits it. */
function useRows(): number {
  const low = useMediaQuery('(min-width: 1024px) and (max-height: 760px)');
  const lower = useMediaQuery('(min-width: 1024px) and (max-height: 680px)');
  const desktop = useMediaQuery('(min-width: 1024px)');
  const { view } = useLedger();
  // A goal coming up takes a line below the cards; on a laptop they give one up, so it still fits.
  const goal = desktop && view !== undefined && plansDueSoon(view.notes, view.today).length > 0;
  return (lower ? 3 : low ? 4 : 5) - (goal ? 1 : 0);
}
/** Debts live on Borçlarım: cards, loans and people. Everything else is the wallet. */
const isDebt = (a: Account) => a.kind === 'card' || a.kind === 'loan' || a.kind === 'person';

/**
 * The dashboard: one glance answers "how much can I spend today, what is coming, where is my money".
 * On a laptop screen it fits without scrolling; on a phone the same cards stack.
 */
export function TodayScreen() {
  const { t } = useTranslation();
  const { view } = useLedger();
  const phone = usePhone();
  const rows = useRows();
  const locale = useIntlLocale();
  const money = useMoney();
  const { openNew } = useEditor();

  const numbers = useMemo(() => {
    if (!view) return undefined;
    const { accounts, transactions, categories, today } = view;
    const horizon = addDaysIso(today, 30);
    return {
      answer: safeToSpend(accounts, transactions, categories, today),
      points: project(accounts, transactions, today, 30),
      month: periodSummary(transactions, monthStart(today), monthEnd(today), accounts),
      mine: sumBalances(accounts, view.balances, (a) => !a.archived && !isDebt(a)),
      // What you owe, without a minus sign — the same total as Borçlarım.
      owe: -accounts
        .filter((a) => !a.archived && isDebt(a))
        .reduce((sum, a) => sum + Math.min(0, view.balances.get(a.id) ?? 0), 0),
      upcoming: transactions
        .filter((tx) => tx.status === 'planned' && effectiveDate(tx, today) <= horizon)
        .sort((a, b) => a.date.localeCompare(b.date)),
      recent: transactions
        .filter((tx) => tx.status === 'done' && tx.date <= today)
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
        .slice(0, rows),
    };
  }, [view, rows]);

  if (!view || !numbers) return null;
  const { answer, points, month, mine, owe, upcoming, recent } = numbers;
  const moneyTags = {
    spendable: money(answer.spendable),
    committed: money(answer.committed),
  };
  const salaryLine = answer.nextIncome && (
    <p className="mt-1.5 text-sm leading-relaxed text-ink-3 short:mt-1 short:leading-normal">
      <Trans
        i18nKey="today.salaryComing"
        values={{
          amount: money(answer.nextIncome.amount),
          date: shortDate(answer.nextIncome.date, locale),
        }}
        components={amountTag}
      />
    </p>
  );
  // Without a payday the money is shared over the days left in the month, today included.
  const countdown = answer.nextIncome
    ? t('today.salaryIn', { count: answer.days })
    : answer.days > 1
      ? t('today.monthEndIn', { count: answer.days - 1 })
      : t('today.monthLast');
  const lowestPoint = points.reduce((m, p) => (p.balance < m.balance ? p : m), points[0]!);
  const firstNegative = points.find((p) => p.balance < 0);

  return (
    <div className="flex flex-col gap-4 lg:gap-5 short:gap-4">
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <p className="text-sm text-ink-3">{longDate(view.today, locale)}</p>
          <div className="mt-0.5 flex items-center gap-1">
            <p className="font-display text-[1.65rem] leading-tight text-ink sm:text-[1.9rem]">
              {countdown}
            </p>
            <HelpButton screen="today" tour="today" />
          </div>
        </div>
        {!phone && <QuickEntry onDetailed={openNew} className="w-full lg:w-[30rem]" />}
      </header>

      <TransactionDnd view={view}>
        <div className="grid gap-4 md:grid-cols-12 lg:gap-5 short:gap-4">
          <section
            data-tour="hero"
            aria-labelledby="hero-question"
            className={cn(card, 'flex flex-col p-5 md:col-span-5 lg:col-span-4 short:p-4')}
          >
            {answer.available >= 0 ? (
              <>
                <h1 id="hero-question" className="text-[0.9375rem] text-ink-2">
                  {t('today.canSpend')}
                </h1>
                <p className="amount mt-1 font-display text-[3.1rem] leading-none font-medium tracking-tight sm:text-[3.4rem] short:text-[2.9rem]">
                  <NumberFlow
                    className="[font-variant-numeric:proportional-nums]"
                    value={Math.floor(answer.daily / 100)}
                    locales={locale}
                    format={{
                      style: 'currency',
                      currency: view.currency,
                      maximumFractionDigits: 0,
                    }}
                  />
                </p>
                <p className="mt-3 text-sm leading-relaxed text-ink-3 short:mt-2 short:leading-normal">
                  <Trans
                    i18nKey={answer.committed > 0 ? 'today.explain' : 'today.explainNone'}
                    values={moneyTags}
                    components={amountTag}
                  />
                </p>
                {salaryLine}
              </>
            ) : (
              <>
                {/* A calm sentence, not an alarm: the number is red, the words say what to do. */}
                <h1
                  id="hero-question"
                  className="font-display text-[1.6rem] leading-tight font-medium text-ink"
                >
                  <Trans
                    i18nKey="today.shortfall"
                    values={{ amount: money(-answer.available) }}
                    components={{ a: <span className="amount text-loss" /> }}
                  />
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-ink-3">
                  <Trans i18nKey="today.shortfallHint" values={moneyTags} components={amountTag} />
                </p>
                {salaryLine}
              </>
            )}
            <dl className="mt-auto grid grid-cols-2 gap-3 border-t border-rule pt-4 max-md:mt-5 md:max-lg:mt-5 short:gap-y-2 short:pt-3">
              <Stat label={t('today.monthIn')}>
                <Amount
                  value={month.income}
                  tone={month.income > 0 ? 'gain' : 'plain'}
                  compact={month.income >= 10_000_000}
                />
              </Stat>
              <Stat label={t('today.monthOut')}>
                <Amount
                  value={month.expense + month.debt}
                  tone={month.expense + month.debt > 0 ? 'spend' : 'plain'}
                  compact={month.expense + month.debt >= 10_000_000}
                />
              </Stat>
              <Stat label={t('today.mine')}>
                <Amount
                  value={mine}
                  tone={mine < 0 ? 'loss' : 'plain'}
                  compact={Math.abs(mine) >= 10_000_000}
                />
              </Stat>
              <Stat label={t('today.owe')}>
                <Amount value={owe} tone="plain" compact={owe >= 10_000_000} />
              </Stat>
            </dl>
          </section>

          <section
            data-tour="ribbon"
            aria-labelledby="ribbon-title"
            className={cn(
              card,
              'min-w-0 p-5 pb-3 md:col-span-7 lg:col-span-8 short:p-4 short:pb-2',
            )}
          >
            <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
              <h2 id="ribbon-title" className="text-[0.9375rem] font-medium">
                {t('today.ribbon')}
              </h2>
              <p className={cn('text-sm', firstNegative ? 'text-loss' : 'text-ink-3')}>
                {firstNegative ? (
                  t('today.belowZero', { date: shortDate(firstNegative.date, locale) })
                ) : (
                  <Trans
                    i18nKey="today.lowest"
                    values={{
                      amount: money(lowestPoint.balance),
                      date: shortDate(lowestPoint.date, locale),
                    }}
                    components={amountTag}
                  />
                )}
              </p>
            </div>
            {points.length > 1 && (
              <Ribbon points={points} today={view.today} height={phone ? 184 : 224} />
            )}
          </section>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:gap-5 xl:grid-cols-3 short:gap-4">
          <EntryList
            list="planned"
            title={t('today.upcoming')}
            to="/transactions?filter=planned"
            items={upcoming.slice(0, rows)}
            more={upcoming.length - rows}
            empty={t('today.noUpcoming')}
            aside={(tx) => nearDate(tx.date, view.today, locale)}
            view={view}
          />
          <EntryList
            list="done"
            title={t('today.recent')}
            to="/transactions"
            items={recent}
            empty={t('today.noRecent')}
            aside={(tx) => nearDate(tx.date, view.today, locale)}
            view={view}
          />
          <AccountsCard view={view} owe={owe} className="md:col-span-2 xl:col-span-1" />
        </div>
      </TransactionDnd>
      <PlansSoon view={view} />
    </div>
  );
}

/** The nearest goal from Günlüğüm whose target day is near or past, in one line; none, no line. */
function PlansSoon({ view }: { view: LedgerView }) {
  const { t } = useTranslation();
  const due = useDueLabel();
  const plans = plansDueSoon(view.notes, view.today);
  const first = plans[0];
  if (!first) return null;
  const label = due(first, view.today);
  const steps = stepProgress(first);
  return (
    <Link
      to="/journal?tab=plan"
      className={cn(card, 'flex min-w-0 items-center gap-3 px-4 py-3 text-sm hover:bg-sunken')}
    >
      <span className="shrink-0 text-[0.9375rem] font-medium">{t('today.plansSoon')}</span>
      <span className="min-w-0 flex-1 truncate">{first.text}</span>
      {steps.total > 0 && (
        <span className="hidden whitespace-nowrap text-ink-3 sm:inline">
          {t('journal.stepCount', steps)}
        </span>
      )}
      <span className={cn('whitespace-nowrap', label.late ? 'text-loss' : 'text-ink-3')}>
        {label.text}
      </span>
      {plans.length > 1 && (
        <span className="font-medium whitespace-nowrap text-pen">
          {t('today.seeMore', { count: plans.length - 1 })}
        </span>
      )}
    </Link>
  );
}

/** Coming up, or recent. A plan dropped on the recent list happened; the other way it is planned again. */
function EntryList({
  list,
  title,
  to,
  items,
  more = 0,
  empty,
  aside,
  view,
}: {
  list: Transaction['status'];
  title: string;
  to: string;
  items: Transaction[];
  more?: number;
  empty: string;
  aside: (tx: Transaction) => string;
  view: LedgerView;
}) {
  const { setNodeRef, dropClass } = useListDrop(list, view);
  return (
    <ListCard
      ref={setNodeRef}
      tour={list === 'planned' ? 'upcoming' : undefined}
      title={title}
      to={to}
      more={more}
      className={dropClass}
    >
      {items.length ? (
        <ul className="-mx-1.5">
          {items.map((tx) => (
            <li key={tx.id} className="flex">
              <TransactionRow tx={tx} view={view} aside={aside(tx)} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-2 text-sm text-ink-3">{empty}</p>
      )}
    </ListCard>
  );
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-[0.8125rem] text-ink-3">{label}</dt>
      <dd className="mt-0.5 text-[0.9375rem] font-medium whitespace-nowrap lg:text-base">
        {children}
      </dd>
    </div>
  );
}

function ListCard({
  ref,
  tour,
  title,
  to,
  more = 0,
  children,
  className,
}: {
  ref?: Ref<HTMLElement>;
  tour?: string;
  title: string;
  to: string;
  more?: number;
  children: ReactNode;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    // min-w-0: a long name in a row truncates instead of widening the card past a narrow phone.
    <section
      ref={ref}
      data-tour={tour}
      className={cn(card, 'min-w-0 px-4 pt-3.5 pb-2 transition-colors', className)}
    >
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <h2 className="text-[0.9375rem] font-medium">{title}</h2>
        <Link to={to} className="text-sm font-medium text-pen hover:underline">
          {more > 0 ? t('today.seeMore', { count: more }) : t('today.seeAll')}
        </Link>
      </div>
      {children}
    </section>
  );
}

/** The wallet only; debts get one line that leads to Borçlarım. */
function AccountsCard({
  view,
  owe,
  className,
}: {
  view: LedgerView;
  owe: number;
  className?: string;
}) {
  const { t } = useTranslation();
  const accounts = view.accounts.filter((a) => !a.archived && !isDebt(a));
  // The line for the debts is one of the rows.
  const rows = useRows() - (owe > 0 ? 1 : 0);
  return (
    <ListCard
      title={t('today.accountsCard')}
      to="/wallet"
      more={accounts.length - rows}
      className={className}
    >
      {/* Side by side when the card spans the width; a list when it sits in a column. */}
      <ul className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-1">
        {accounts.slice(0, rows).map((a) => {
          const Icon = KIND_ICONS[a.kind];
          const balance = view.balances.get(a.id) ?? 0;
          return (
            <li key={a.id} className="flex h-10 items-center gap-2.5 text-sm">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-sunken text-ink-2">
                <Icon className="size-4" strokeWidth={1.75} />
              </span>
              <span className="min-w-0 flex-1 truncate font-medium">{a.name}</span>
              <Amount
                value={balance}
                tone={balance < 0 ? 'loss' : 'plain'}
                className="font-medium"
              />
            </li>
          );
        })}
      </ul>
      {owe > 0 && (
        <Link
          to="/debts"
          className="mt-1 flex h-10 items-center justify-between gap-2.5 border-t border-rule text-sm text-ink-2 hover:text-ink"
        >
          <span>{t('today.debtsLink')}</span>
          <Amount value={owe} tone="plain" className="font-medium" />
        </Link>
      )}
    </ListCard>
  );
}
