import { Command } from 'cmdk';
import {
  ChartColumnBig,
  ChartPie,
  ArrowLeftRight,
  Compass,
  Eye,
  House,
  Banknote,
  BookOpen,
  Clock,
  CreditCard,
  Wallet,
  Languages,
  Plus,
  Settings,
  SunMoon,
  CornerDownLeft,
} from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { nextTheme, readPreferences, setPreferences } from '@/app/preferences';
import { defaultAccountFor, newId, useLedger } from '@/data/queries';
import { FALLBACK_CATEGORY_ID } from '@/domain/categories';
import { parseQuickEntry } from '@/domain/quickEntry';
import { useCategoryLabel, useMoney } from '@/ui/format';
import { useEditor } from '../transactions/editorContext';
import { useTransactionCommands } from '../transactions/useTransactionCommands';
import { replayTour } from '../tour/startTour';

/** Ctrl K: go anywhere, do anything — and if what you type is an entry, save it from here. */
export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { view } = useLedger();
  const { openNew } = useEditor();
  const { create } = useTransactionCommands();
  const categoryLabel = useCategoryLabel();
  const money = useMoney();
  const [search, setSearch] = useState('');

  const entry = useMemo(() => {
    if (!view || !search.trim()) return undefined;
    const parsed = parseQuickEntry(search, {
      today: view.today,
      categories: view.categories,
      accounts: view.accounts,
      categoryLabel,
    });
    const account = parsed.accountId
      ? view.accountById.get(parsed.accountId)
      : defaultAccountFor(parsed.kind, view.accounts);
    if (parsed.amount === null || !account) return undefined;
    const category = view.categoryById.get(parsed.categoryId ?? FALLBACK_CATEGORY_ID[parsed.kind]);
    const title = `${parsed.note || categoryLabel(category)} ${money(parsed.kind === 'income' ? parsed.amount : -parsed.amount, { signDisplay: 'exceptZero' })}`;
    return { parsed, account, title };
  }, [search, view, categoryLabel, money]);

  const run = (action: () => void) => {
    onOpenChange(false);
    setSearch('');
    action();
  };

  return (
    <Command.Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setSearch('');
      }}
      label={t('palette.actions')}
      overlayClassName="fixed inset-0 z-40 bg-ink/25 backdrop-blur-[2px] dark:bg-black/55"
      contentClassName="fixed top-[12vh] left-1/2 z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-3xl border border-rule bg-surface shadow-lift"
    >
      <Command.Input
        value={search}
        onValueChange={setSearch}
        placeholder={t('palette.placeholder')}
        className="h-14 w-full border-b border-rule bg-transparent px-5 text-base outline-none placeholder:text-ink-3"
      />
      <Command.List className="max-h-[60vh] overflow-y-auto p-2">
        <Command.Empty className="px-4 py-6 text-center text-sm text-ink-3">
          {t('palette.empty')}
        </Command.Empty>
        {entry && (
          <Command.Group heading={t('quick.label')} className={groupClass}>
            <Item
              forceMount
              value={`entry ${search}`}
              icon={<CornerDownLeft />}
              onSelect={() =>
                run(() => {
                  const stamp = new Date().toISOString();
                  void create({
                    id: newId(),
                    kind: entry.parsed.kind,
                    amount: entry.parsed.amount!,
                    accountId: entry.account.id,
                    categoryId: entry.parsed.categoryId ?? FALLBACK_CATEGORY_ID[entry.parsed.kind],
                    date: entry.parsed.date,
                    status: entry.parsed.status,
                    note: entry.parsed.note,
                    createdAt: stamp,
                    updatedAt: stamp,
                  });
                })
              }
            >
              <span className="amount">{t('palette.save', { title: entry.title })}</span>
            </Item>
          </Command.Group>
        )}
        <Command.Group heading={t('palette.go')} className={groupClass}>
          <Item icon={<House />} onSelect={() => run(() => navigate('/'))}>
            {t('nav.today')}
          </Item>
          <Item icon={<ArrowLeftRight />} onSelect={() => run(() => navigate('/transactions'))}>
            {t('nav.transactions')}
          </Item>
          <Item icon={<ChartPie />} onSelect={() => run(() => navigate('/budget'))}>
            {t('nav.budget')}
          </Item>
          <Item icon={<ChartColumnBig />} onSelect={() => run(() => navigate('/reports'))}>
            {t('nav.reports')}
          </Item>
          <Item icon={<Wallet />} onSelect={() => run(() => navigate('/wallet'))}>
            {t('nav.wallet')}
          </Item>
          <Item icon={<CreditCard />} onSelect={() => run(() => navigate('/debts'))}>
            {t('nav.debts')}
          </Item>
          <Item icon={<Banknote />} onSelect={() => run(() => navigate('/salary'))}>
            {t('nav.salary')}
          </Item>
          <Item icon={<Clock />} onSelect={() => run(() => navigate('/work'))}>
            {t('nav.work')}
          </Item>
          <Item icon={<BookOpen />} onSelect={() => run(() => navigate('/journal'))}>
            {t('nav.journal')}
          </Item>
          <Item icon={<Settings />} onSelect={() => run(() => navigate('/settings'))}>
            {t('nav.settings')}
          </Item>
        </Command.Group>
        <Command.Group heading={t('palette.actions')} className={groupClass}>
          <Item icon={<Plus />} onSelect={() => run(() => openNew())}>
            {t('palette.newEntry')}
          </Item>
          <Item
            icon={<Eye />}
            onSelect={() =>
              run(() => setPreferences({ hideAmounts: !readPreferences().hideAmounts }))
            }
          >
            {t('palette.toggleHide')}
          </Item>
          <Item
            icon={<SunMoon />}
            onSelect={() =>
              run(() => setPreferences({ theme: nextTheme(readPreferences().theme) }))
            }
          >
            {t('palette.toggleTheme')}
          </Item>
          <Item
            icon={<Languages />}
            onSelect={() =>
              run(() => setPreferences({ locale: readPreferences().locale === 'tr' ? 'en' : 'tr' }))
            }
          >
            {t('palette.toggleLanguage')}
          </Item>
          <Item icon={<Compass />} onSelect={() => run(() => replayTour(() => navigate('/')))}>
            {t('palette.tour')}
          </Item>
        </Command.Group>
      </Command.List>
    </Command.Dialog>
  );
}

const groupClass =
  '[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-ink-3';

function Item({
  icon,
  children,
  onSelect,
  value,
  forceMount,
}: {
  icon: ReactNode;
  children: ReactNode;
  onSelect: () => void;
  value?: string;
  forceMount?: boolean;
}) {
  return (
    <Command.Item
      value={value}
      forceMount={forceMount}
      onSelect={onSelect}
      className="flex h-11 cursor-pointer items-center gap-3 rounded-xl px-3 text-[0.9375rem] text-ink-2 data-[selected=true]:bg-sunken data-[selected=true]:text-ink [&_svg]:size-[1.1rem] [&_svg]:shrink-0"
    >
      {icon}
      {children}
    </Command.Item>
  );
}
