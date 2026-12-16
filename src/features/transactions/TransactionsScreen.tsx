import { CalendarDays, ChevronLeft, ChevronRight, Plus, Search, X } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { setPreferences, usePreferences } from '@/app/preferences';
import { useLedger, type LedgerView } from '@/data/queries';
import { isDebtPayment } from '@/domain/balances';
import { addMonthsIso, fromIso, monthEnd, monthKey, monthStart, todayIso } from '@/domain/dates';
import { normalize } from '@/domain/quickEntry';
import type { Id, IsoDate, Minor, Transaction } from '@/domain/types';
import { Amount } from '@/ui/Amount';
import { Button } from '@/ui/Button';
import { controlClass, Select } from '@/ui/Field';
import { cn } from '@/ui/cn';
import { formatDay, monthTitle, shortDate, useCategoryLabel, useIntlLocale } from '@/ui/format';
import { PeriodPicker } from '@/ui/PeriodPicker';
import { Segmented } from '@/ui/Segmented';
import { usePhone } from '@/ui/useMediaQuery';
import { ScreenTitle } from '../shell/ScreenTitle';
import { DayStrip } from './DayStrip';
import { useEditor } from './editorContext';
import { MonthCalendar, type DayTotals } from './MonthCalendar';
import { QuickEntry } from './QuickEntry';
import { TransactionDnd } from './TransactionDnd';
import { useListDrop } from './transactionDrag';
import { TransactionRow } from './TransactionRow';

const card = 'rounded-2xl border border-rule bg-surface';
type Side = Transaction['status'];

interface ListData {
  items: Transaction[];
  in: Minor;
  out: Minor;
}

const byDate = (a: Transaction, b: Transaction) =>
  a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt);

/**
 * The ledger itself, in two lists: what happened and what is still to come. The line of days above
 * them picks a day and takes dropped entries; a button swaps it for the big month calendar.
 */
export function TransactionsScreen() {
  const { t } = useTranslation();
  const { view } = useLedger();
  const locale = useIntlLocale();
  const phone = usePhone();
  const categoryLabel = useCategoryLabel();
  const { openNew } = useEditor();
  const { calendar } = usePreferences();
  const [params, setParams] = useSearchParams();
  const [month, setMonth] = useState(() => monthStart(view?.today ?? todayIso()));
  const [selected, setSelected] = useState<IsoDate | null>(null);
  const [search, setSearch] = useState('');
  /** `all`, `expense`, `income`, `transfer` or `acc:<id>`. */
  const [only, setOnly] = useState('all');
  /** On a phone the search row opens from its icon. */
  const [searching, setSearching] = useState(false);
  const side: Side = params.get('filter') === 'planned' ? 'planned' : 'done';

  const result = useMemo(() => {
    if (!view) return undefined;
    const to = monthEnd(month);
    const current = monthKey(month) === monthKey(view.today);
    const needle = normalize(search.trim());
    const accountId: Id | undefined = only.startsWith('acc:') ? only.slice(4) : undefined;
    const loans = new Set(view.accounts.filter((a) => a.kind === 'loan').map((a) => a.id));
    const matches = (tx: Transaction) => {
      if (accountId) {
        if (tx.accountId !== accountId && tx.toAccountId !== accountId) return false;
      } else if (only !== 'all' && tx.kind !== only) return false;
      if (!needle) return true;
      return normalize(
        [
          tx.note,
          categoryLabel(view.categoryById.get(tx.categoryId ?? '')),
          view.accountById.get(tx.accountId)?.name,
          view.accountById.get(tx.toAccountId ?? '')?.name,
        ].join(' '),
      ).includes(needle);
    };
    const inMonth: Transaction[] = [];
    // A plan left behind in an earlier month still waits: it stays in this month's list.
    const late: Transaction[] = [];
    let next = 0;
    const nextMonth = monthKey(addMonthsIso(month, 1));
    for (const tx of view.transactions) {
      if (!matches(tx)) continue;
      if (tx.date >= month && tx.date <= to) inMonth.push(tx);
      else if (tx.status !== 'planned') continue;
      else if (current && tx.date < month) late.push(tx);
      else if (monthKey(tx.date) === nextMonth) next += 1;
    }

    const totals = new Map<IsoDate, DayTotals>();
    for (const tx of inMonth) {
      const day = totals.get(tx.date) ?? { in: 0, out: 0, plannedOnly: true, count: 0 };
      if (tx.kind === 'income') day.in += tx.amount;
      else if (tx.kind === 'expense' || isDebtPayment(tx, loans)) day.out += tx.amount;
      day.plannedOnly &&= tx.status === 'planned';
      day.count += 1;
      totals.set(tx.date, day);
    }

    const shown = selected ? inMonth.filter((tx) => tx.date === selected) : [...late, ...inMonth];
    const list = (status: Side): ListData => {
      const items = shown.filter((tx) => tx.status === status).sort(byDate);
      const sum = (test: (tx: Transaction) => boolean) =>
        items.reduce((total, tx) => (test(tx) ? total + tx.amount : total), 0);
      return {
        // What happened reads backwards from today; what is to come reads forwards.
        items: status === 'done' ? items.reverse() : items,
        in: sum((tx) => tx.kind === 'income'),
        out: sum((tx) => tx.kind === 'expense' || isDebtPayment(tx, loans)),
      };
    };
    return { totals, current, next, done: list('done'), planned: list('planned') };
  }, [view, month, selected, search, only, categoryLabel]);

  if (!view || !result) return null;
  const filtered = Boolean(search.trim() || only !== 'all');
  const changeMonth = (to: IsoDate) => {
    setMonth(to);
    setSelected(null);
  };
  const addDay = selected ?? (result.current ? view.today : month);
  const days = {
    month,
    today: view.today,
    totals: result.totals,
    selected,
    onSelect: setSelected,
    locale,
  };
  const empty = (status: Side) =>
    filtered
      ? t('list.emptyFiltered')
      : selected
        ? t('list.emptyDay')
        : status === 'done'
          ? t('list.emptyDone')
          : t('list.emptyPlanned');
  const clearFilters = () => {
    setSearch('');
    setOnly('all');
  };
  const clear = filtered && (
    <Button variant="ghost" size="sm" onClick={clearFilters}>
      {t('list.clear')}
    </Button>
  );
  const calendarButton = (
    <Button
      variant={calendar ? 'secondary' : 'ghost'}
      size="icon"
      aria-pressed={calendar}
      aria-label={t('list.calendar')}
      title={t('list.calendar')}
      onClick={() => setPreferences({ calendar: !calendar })}
    >
      <CalendarDays />
    </Button>
  );
  // Beside the big calendar or on a phone there is no room for the account's name.
  const tight = calendar || phone;
  const lists = {
    done: (
      <LedgerList side="done" data={result.done} view={view} tight={tight} empty={empty('done')} />
    ),
    planned: (
      <LedgerList
        side="planned"
        data={result.planned}
        view={view}
        tight={tight}
        empty={empty('planned')}
      >
        {!selected && result.next > 0 && (
          <Button
            variant="ghost"
            size="sm"
            className="mt-1 self-start text-pen"
            onClick={() => changeMonth(addMonthsIso(month, 1))}
          >
            {t('list.nextPlanned', {
              count: result.next,
              month: monthTitle(addMonthsIso(month, 1), locale),
            })}
          </Button>
        )}
      </LedgerList>
    ),
  };

  return (
    <div className="flex flex-col gap-3 lg:h-[calc(100dvh-3.5rem)] lg:gap-4">
      <header className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
        <ScreenTitle screen="transactions" tour="transactions">
          {t('nav.transactions')}
        </ScreenTitle>
        {!phone && <QuickEntry onDetailed={openNew} className="w-full lg:w-[30rem]" />}
      </header>

      <TransactionDnd view={view}>
        <div
          data-tour="filter"
          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2"
        >
          <div className="flex items-center gap-1 max-sm:w-full">
            <Button
              variant="ghost"
              size="icon"
              className="-ml-2"
              aria-label={t('list.prevMonth')}
              onClick={() => changeMonth(addMonthsIso(month, -1))}
            >
              <ChevronLeft />
            </Button>
            <h2 aria-live="polite" className="min-w-28 text-center">
              <PeriodPicker
                mode="month"
                value={{ from: month, to: monthEnd(month) }}
                today={view.today}
                className="justify-center px-2 text-[0.9375rem] font-medium"
                onSelect={({ from }) => changeMonth(monthStart(from))}
              />
            </h2>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('list.nextMonth')}
              onClick={() => changeMonth(addMonthsIso(month, 1))}
            >
              <ChevronRight />
            </Button>
            {!result.current && (
              <Button variant="ghost" size="sm" onClick={() => changeMonth(monthStart(view.today))}>
                {t('list.thisMonth')}
              </Button>
            )}
            {selected && (
              <Button
                size="sm"
                className="bg-pen-soft"
                title={t('list.wholeMonth')}
                aria-label={t('list.wholeMonth')}
                onClick={() => setSelected(null)}
              >
                {phone ? shortDate(selected, locale) : formatDay(selected, view.today, locale)}
                <X />
              </Button>
            )}
            {phone && (
              <span className="ml-auto flex">
                <Button
                  variant={searching ? 'secondary' : 'ghost'}
                  size="icon"
                  aria-expanded={searching}
                  aria-label={t('list.search')}
                  onClick={() => {
                    setSearching(!searching);
                    if (searching) clearFilters();
                  }}
                >
                  <Search />
                </Button>
                {calendarButton}
              </span>
            )}
          </div>
          <div
            className={cn('flex items-center gap-2 max-sm:w-full', phone && !searching && 'hidden')}
          >
            {clear}
            <div className="relative min-w-0 flex-1 sm:w-48">
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3"
              />
              <input
                type="search"
                aria-label={t('list.search')}
                placeholder={t('list.search')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={cn(controlClass, 'h-10 pl-9 text-sm')}
              />
            </div>
            <Select
              aria-label={t('list.show')}
              value={only}
              onChange={(e) => setOnly(e.target.value)}
              className="h-10 w-32 text-sm sm:w-36"
            >
              <option value="all">{t('list.all')}</option>
              {(['expense', 'income', 'transfer'] as const).map((kind) => (
                <option key={kind} value={kind}>
                  {t(`tx.kinds.${kind}`)}
                </option>
              ))}
              <optgroup label={t('accounts.title')}>
                {view.accounts.map((a) => (
                  <option key={a.id} value={`acc:${a.id}`}>
                    {a.name}
                  </option>
                ))}
              </optgroup>
            </Select>
            {!phone && calendarButton}
            <Button
              className="h-10 max-sm:hidden"
              onClick={() => openNew({ date: addDay, planned: addDay > view.today })}
            >
              <Plus />
              {selected ? t('list.addDay') : t('nav.add')}
            </Button>
          </div>
        </div>

        {!calendar && (
          // On a phone the days stay in reach while the list scrolls, so a held entry can go there.
          <section
            data-tour="days"
            aria-label={monthTitle(month, locale)}
            className={cn(card, 'p-1 max-sm:sticky max-sm:top-15 max-sm:z-20')}
          >
            <DayStrip {...days} />
          </section>
        )}

        {phone ? (
          <>
            {calendar && (
              <section data-tour="days" className={cn(card, 'p-3')}>
                <MonthCalendar {...days} />
              </section>
            )}
            <div className="flex items-center gap-2">
              <Segmented
                label={t('nav.transactions')}
                value={side}
                onChange={(next) =>
                  setParams(next === 'planned' ? { filter: 'planned' } : {}, { replace: true })
                }
                options={[
                  { value: 'done', label: `${t('list.done')} (${result.done.items.length})` },
                  {
                    value: 'planned',
                    label: `${t('list.toCome')} (${result.planned.items.length})`,
                  },
                ]}
                className="flex-1"
              />
              <Button
                size="icon"
                aria-label={selected ? t('list.addDay') : t('nav.add')}
                onClick={() => openNew({ date: addDay, planned: addDay > view.today })}
              >
                <Plus />
              </Button>
            </div>
            {lists[side]}
          </>
        ) : (
          <div
            className={cn(
              'grid gap-4 lg:min-h-0 lg:flex-1',
              calendar
                ? 'lg:grid-cols-2 lg:grid-rows-2 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)] xl:grid-rows-1'
                : 'md:grid-cols-2',
            )}
          >
            {calendar && (
              <section
                data-tour="days"
                aria-label={monthTitle(month, locale)}
                className={cn(card, 'p-3 lg:row-span-2 lg:overflow-y-auto xl:row-span-1')}
              >
                <MonthCalendar {...days} />
              </section>
            )}
            {lists.done}
            {lists.planned}
          </div>
        )}
      </TransactionDnd>
    </div>
  );
}

/** One page of the ledger: the day in the margin once, then one line per entry. */
function LedgerList({
  side,
  data,
  view,
  tight,
  empty,
  children,
}: {
  side: Side;
  data: ListData;
  view: LedgerView;
  tight: boolean;
  empty: string;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const locale = useIntlLocale();
  const { setNodeRef, dropClass } = useListDrop(side, view);
  const name = t(side === 'done' ? 'list.done' : 'list.toCome');
  const weekday = useMemo(() => new Intl.DateTimeFormat(locale, { weekday: 'short' }), [locale]);
  const short = useMemo(
    () => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }),
    [locale],
  );
  return (
    <section
      ref={setNodeRef}
      data-tour={side}
      aria-label={name}
      className={cn(
        card,
        'flex min-w-0 flex-col px-3 pt-3 pb-2 transition-colors max-sm:min-h-64 lg:min-h-0',
        dropClass,
      )}
    >
      <div className="flex items-baseline justify-between gap-3 px-1.5 pb-2">
        {/* On a phone the switch above already says which list this is. */}
        <h3 className="text-[0.9375rem] font-medium max-sm:sr-only">{name}</h3>
        <p className="ml-auto flex gap-3 text-sm whitespace-nowrap">
          {data.in > 0 && <Amount value={data.in} signed tone="gain" />}
          {data.out > 0 && <Amount value={-data.out} signed tone="spend" />}
        </p>
      </div>
      {data.items.length ? (
        // On a laptop the page stays still: each list scrolls in its own card.
        <ul className="-mr-2 flex flex-col pr-2 lg:min-h-0 lg:overflow-y-auto">
          {data.items.map((tx, i) => {
            const first = data.items[i - 1]?.date !== tx.date;
            const date = fromIso(tx.date);
            const isToday = tx.date === view.today;
            return (
              <li
                key={tx.id}
                className={cn(
                  'flex items-center gap-1',
                  first && i > 0 && 'mt-0.5 border-t border-rule pt-0.5',
                )}
              >
                <span
                  className={cn(
                    'w-[4.6rem] shrink-0 pl-1.5 text-[0.8125rem] whitespace-nowrap',
                    isToday ? 'font-medium text-pen' : 'text-ink-3',
                  )}
                >
                  {/* The day is written once, but every line keeps it for a screen reader. */}
                  <span className={first ? undefined : 'sr-only'}>
                    {isToday ? t('common.today') : `${short.format(date)} ${weekday.format(date)}`}
                  </span>
                </span>
                <TransactionRow
                  tx={tx}
                  view={view}
                  aside={
                    tight || tx.kind === 'transfer'
                      ? undefined
                      : view.accountById.get(tx.accountId)?.name
                  }
                />
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="px-1.5 py-6 text-center text-sm text-ink-3">{empty}</p>
      )}
      {children}
    </section>
  );
}
