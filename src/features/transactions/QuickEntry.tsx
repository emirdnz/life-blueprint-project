import { CornerDownLeft, Minus, PenLine, Plus, SlidersHorizontal } from 'lucide-react';
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { defaultAccountFor, newId, useLedger } from '@/data/queries';
import { FALLBACK_CATEGORY_ID } from '@/domain/categories';
import { addDaysIso, isValidIso } from '@/domain/dates';
import { amountToInput, parseAmount } from '@/domain/money';
import { parseQuickEntry } from '@/domain/quickEntry';
import { applyPicks, keepPicks, type QuickPicks } from '@/domain/quickPicks';
import type { Transaction } from '@/domain/types';
import { KIND_ICONS } from '@/ui/accountIcons';
import { Amount } from '@/ui/Amount';
import { Button } from '@/ui/Button';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { cn } from '@/ui/cn';
import { controlClass } from '@/ui/Field';
import { nearDate, useCategoryLabel, useIntlLocale } from '@/ui/format';
import type { Draft } from './TransactionSheet';
import { useTransactionCommands } from './useTransactionCommands';

type Part = 'amount' | 'place' | 'account' | 'date';

/**
 * The one-line entry. Click it and five parts show what an entry is made of: in or out, how much,
 * where, paid how, when. They fill in as you type, in any order — or pick each one by hand.
 */
export const QuickEntry = forwardRef<
  HTMLInputElement,
  {
    onDetailed: (draft: Partial<Draft>) => void;
    onSaved?: () => void;
    autoFocus?: boolean;
    /** In a sheet the parts are always open, in the flow; on a page they float over it. */
    inline?: boolean;
    className?: string;
  }
>(function QuickEntry({ onDetailed, onSaved, autoFocus, inline = false, className }, ref) {
  const { t, i18n } = useTranslation();
  const { view } = useLedger();
  const locale = useIntlLocale();
  const categoryLabel = useCategoryLabel();
  const { create } = useTransactionCommands();
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => input.current!, []);
  const [text, setText] = useState('');
  const [picks, setPicks] = useState<QuickPicks>({});
  const [focused, setFocused] = useState(false);
  const [part, setPart] = useState<Part | null>(null);
  const [amountText, setAmountText] = useState('');
  const [nudge, setNudge] = useState(false);
  const open = inline || focused;

  useEffect(() => {
    if (!focused) return;
    const close = (e: PointerEvent) => {
      if (box.current?.contains(e.target as Node)) return;
      setFocused(false);
      setPart(null);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [focused]);

  const parse = useMemo(() => {
    if (!view) return undefined;
    const context = {
      today: view.today,
      categories: view.categories,
      accounts: view.accounts,
      categoryLabel,
    };
    return (value: string) => parseQuickEntry(value, context);
  }, [view, categoryLabel]);
  const entry = useMemo(
    () =>
      view && parse ? applyPicks(parse(text), picks, view.today, view.categoryById) : undefined,
    [view, parse, text, picks],
  );
  if (!view || !parse || !entry) return null;

  const account = entry.accountId
    ? view.accountById.get(entry.accountId)
    : defaultAccountFor(entry.kind, view.accounts);
  const category = entry.categoryId ? view.categoryById.get(entry.categoryId) : undefined;
  const untouched =
    !text.trim() && Object.values(picks).every((v) => v === undefined || v === null);
  const payable = view.accounts.filter(
    (a) => !a.archived && a.kind !== 'loan' && a.kind !== 'person',
  );

  const clear = () => {
    setText('');
    setPicks({});
    setAmountText('');
    setPart(null);
    setNudge(false);
  };
  const askAmount = () => {
    setAmountText(entry.amount === null ? '' : amountToInput(entry.amount, i18n.language));
    setPart('amount');
  };
  const toggle = (next: Part) => {
    if (part === next) setPart(null);
    else if (next === 'amount') askAmount();
    else setPart(next);
  };
  /** One pick leads to the next: without an amount yet, the amount is asked for. */
  const pick = (chosen: QuickPicks) => {
    setPicks((p) => ({ ...p, ...chosen }));
    if (entry.amount === null) return askAmount();
    setPart(null);
    input.current?.focus();
  };

  const save = async () => {
    if (!account) {
      toast(t('quick.needAccount'));
      return;
    }
    if (entry.amount === null) {
      setNudge(true);
      setFocused(true);
      askAmount();
      return;
    }
    const stamp = new Date().toISOString();
    const tx: Transaction = {
      id: newId(),
      kind: entry.kind,
      amount: entry.amount,
      accountId: account.id,
      categoryId: entry.categoryId ?? FALLBACK_CATEGORY_ID[entry.kind],
      date: entry.date,
      status: entry.status,
      note: entry.note,
      createdAt: stamp,
      updatedAt: stamp,
    };
    // Ready for the next entry, with the parts out of the way so the result shows.
    input.current?.focus();
    clear();
    setFocused(false);
    await create(tx);
    onSaved?.();
  };

  return (
    <div
      ref={box}
      data-tour="quick"
      onBlur={(e) => {
        // Tab moved on to something else; a click elsewhere is caught by the listener above.
        if (e.relatedTarget && !box.current?.contains(e.relatedTarget)) {
          setFocused(false);
          setPart(null);
        }
      }}
      className={cn(
        'relative rounded-2xl border border-rule bg-surface shadow-lift',
        open && !inline && 'rounded-b-none',
        className,
      )}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        onKeyDown={(e) => {
          if (e.key !== 'Escape' || inline) return;
          if (part) {
            setPart(null);
            input.current?.focus();
          } else {
            clear();
            setFocused(false);
            input.current?.blur();
          }
        }}
      >
        <div className="flex items-center gap-2 py-1.5 pr-1.5 pl-4">
          <PenLine aria-hidden className="size-5 shrink-0 text-pen" strokeWidth={1.75} />
          <label className="sr-only" htmlFor="quick-entry">
            {t('quick.label')}
          </label>
          <input
            ref={input}
            id="quick-entry"
            value={text}
            autoFocus={autoFocus}
            autoComplete="off"
            enterKeyHint="done"
            onFocus={() => setFocused(true)}
            onClick={() => setFocused(true)}
            onChange={(e) => {
              const next = e.target.value;
              setPicks((p) => keepPicks(parse(text), parse(next), p));
              setText(next);
              setPart(null);
              setFocused(true);
              setNudge(false);
            }}
            placeholder={t(inline ? 'quick.placeholderShort' : 'quick.placeholder')}
            className="h-11 min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-3 focus-visible:outline-none"
          />
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('quick.detailed')}
            title={t('quick.detailed')}
            onClick={() => {
              setFocused(false);
              onDetailed(
                untouched
                  ? {}
                  : {
                      kind: entry.kind,
                      amount: entry.amount ?? undefined,
                      categoryId: entry.categoryId,
                      accountId: account?.id,
                      date: entry.date,
                      note: entry.note,
                      planned: entry.status === 'planned',
                    },
              );
              clear();
            }}
          >
            <SlidersHorizontal />
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="icon"
            aria-label={t('quick.save')}
            title={t('quick.hint')}
            disabled={untouched}
          >
            <CornerDownLeft />
          </Button>
        </div>

        {open && (
          <div
            className={cn(
              'border-rule bg-surface px-2 pt-2.5 pb-3 sm:px-3',
              inline
                ? 'border-t'
                : 'absolute -inset-x-px top-full z-30 rounded-b-2xl border shadow-lift',
            )}
          >
            <div
              role="group"
              aria-label={t('quick.parts')}
              className="flex flex-wrap gap-1 sm:gap-1.5"
            >
              <Chip
                filled
                label={t(`tx.kinds.${entry.kind}`)}
                title={t('quick.flip')}
                onClick={() => {
                  setPicks((p) => ({
                    ...p,
                    kind: entry.kind === 'income' ? 'expense' : 'income',
                  }));
                  if (part === 'place') setPart(null);
                }}
              >
                {entry.kind === 'income' ? (
                  <Plus className="size-3.5 text-gain" strokeWidth={2.5} />
                ) : (
                  <Minus className="size-3.5 text-spend" strokeWidth={2.5} />
                )}
                {t(`tx.kinds.${entry.kind}`)}
              </Chip>
              <Chip
                filled={entry.amount !== null}
                active={part === 'amount'}
                warn={nudge && entry.amount === null}
                label={t('tx.amount')}
                onClick={() => toggle('amount')}
              >
                {entry.amount === null ? (
                  t('tx.amount')
                ) : (
                  <Amount value={entry.amount} className="font-medium" />
                )}
              </Chip>
              <Chip
                filled={Boolean(category ?? entry.note)}
                active={part === 'place'}
                label={t('quick.place')}
                onClick={() => toggle('place')}
              >
                <span className="max-w-32 truncate">
                  {category ? categoryLabel(category) : entry.note || t('quick.place')}
                </span>
              </Chip>
              <Chip
                filled={Boolean(entry.accountId)}
                active={part === 'account'}
                label={t('quick.account')}
                onClick={() => toggle('account')}
              >
                <span className="max-w-32 truncate">{account?.name ?? t('quick.account')}</span>
              </Chip>
              <Chip
                filled={Boolean(entry.dateGiven)}
                active={part === 'date'}
                label={t('tx.date')}
                onClick={() => toggle('date')}
              >
                {nearDate(entry.date, view.today, locale)}
              </Chip>
            </div>

            {part === 'amount' && (
              <input
                // The amount field answers the amount chip, so it takes the cursor when it opens.
                autoFocus
                aria-label={t('tx.amount')}
                inputMode="decimal"
                autoComplete="off"
                enterKeyHint="done"
                placeholder="0"
                value={amountText}
                onChange={(e) => {
                  const amount = parseAmount(e.target.value);
                  setAmountText(e.target.value);
                  setNudge(false);
                  setPicks((p) => ({ ...p, amount: amount && amount > 0 ? amount : null }));
                }}
                className={cn(controlClass, 'amount mt-2.5 h-12 font-display text-2xl')}
              />
            )}
            {part === 'place' && (
              <Choices>
                {view.categories
                  .filter((c) => !c.archived && c.kind === entry.kind)
                  .map((c) => (
                    <Choice
                      key={c.id}
                      active={c.id === entry.categoryId}
                      onClick={() => pick({ categoryId: c.id, kind: undefined })}
                    >
                      <CategoryIcon
                        icon={c.icon}
                        income={c.kind === 'income'}
                        className="size-6 [&_svg]:size-3.5"
                      />
                      {categoryLabel(c)}
                    </Choice>
                  ))}
              </Choices>
            )}
            {part === 'account' && (
              <Choices>
                {payable.map((a) => {
                  const Icon = KIND_ICONS[a.kind];
                  return (
                    <Choice
                      key={a.id}
                      active={a.id === account?.id}
                      onClick={() => pick({ accountId: a.id })}
                    >
                      <Icon className="ml-1 size-4 text-ink-3" strokeWidth={1.75} />
                      {a.name}
                    </Choice>
                  );
                })}
              </Choices>
            )}
            {part === 'date' && (
              <Choices>
                {[-1, 0, 1].map((offset) => {
                  const day = addDaysIso(view.today, offset);
                  return (
                    <Choice
                      key={offset}
                      active={day === entry.date}
                      onClick={() => pick({ date: day })}
                    >
                      <span className="px-1">{nearDate(day, view.today, locale)}</span>
                    </Choice>
                  );
                })}
                <input
                  type="date"
                  lang={locale}
                  aria-label={t('tx.date')}
                  value={entry.date}
                  onChange={(e) => {
                    const day = e.target.value;
                    // While a year is being typed the field passes through years like 0002.
                    if (isValidIso(day) && day >= '2000') setPicks((p) => ({ ...p, date: day }));
                  }}
                  className="h-10 rounded-full border border-rule bg-surface px-3 text-[0.8125rem] outline-none focus:border-pen sm:h-9"
                />
              </Choices>
            )}

            <p aria-live="polite" className="mt-2.5 px-1 text-[0.8125rem] text-ink-3 empty:hidden">
              {nudge && entry.amount === null ? (
                <span className="text-warn">{t('quick.needAmount')}</span>
              ) : entry.status === 'planned' ? (
                <span className="text-pen">{t('quick.willPlan')}</span>
              ) : untouched && !inline ? (
                t('quick.example')
              ) : entry.note && category ? (
                `“${entry.note}”`
              ) : inline ? null : (
                t('quick.hint')
              )}
            </p>
          </div>
        )}
      </form>
    </div>
  );
});

function Chip({
  filled = false,
  active = false,
  warn = false,
  label,
  title,
  onClick,
  children,
}: {
  filled?: boolean;
  active?: boolean;
  warn?: boolean;
  label: string;
  title?: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={title ?? label}
      aria-expanded={active}
      onClick={onClick}
      className={cn(
        'inline-flex h-10 items-center gap-1 rounded-full border px-2 text-[0.8125rem] whitespace-nowrap transition-colors hover:border-ink-3 sm:h-8 sm:px-3',
        filled ? 'border-transparent bg-sunken text-ink' : 'border-dashed border-rule text-ink-3',
        warn && 'border-warn bg-warn-soft text-warn',
        active && 'border-solid border-pen bg-pen-soft text-ink',
      )}
    >
      {children}
    </button>
  );
}

const Choices = ({ children }: { children: ReactNode }) => (
  <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-rule pt-2.5">{children}</div>
);

function Choice({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'inline-flex h-10 items-center gap-1.5 rounded-full border pr-3 pl-1.5 text-[0.8125rem] transition-colors sm:h-9',
        active ? 'border-pen bg-pen-soft text-ink' : 'border-rule text-ink-2 hover:border-ink-3',
      )}
    >
      {children}
    </button>
  );
}
