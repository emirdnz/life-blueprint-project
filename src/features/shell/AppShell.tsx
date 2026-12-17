import {
  ArrowLeftRight,
  Banknote,
  BookOpen,
  ChartColumnBig,
  ChartPie,
  Clock,
  Command as CommandIcon,
  CreditCard,
  Eye,
  EyeOff,
  House,
  LogOut,
  Menu,
  Plus,
  Settings,
  Wallet,
} from 'lucide-react';
import { Suspense, useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, Outlet, useLocation } from 'react-router';
import { setPreferences, usePreferences } from '@/app/preferences';
import { useSession } from '@/data/session';
import { cn } from '@/ui/cn';
import { Sheet } from '@/ui/Sheet';
import { usePhone } from '@/ui/useMediaQuery';
import { News } from '../help/HelpSheet';
import { useEditor } from '../transactions/editorContext';
import { CommandPalette } from './CommandPalette';
import { SyncBadge } from './SyncStatus';
import { preloadScreens } from '@/app/screens';

/** The places used every day sit in the phone's tab bar; every other screen is one tap away in Menu. */
const PHONE_TABS: ReadonlySet<string> = new Set(['/', '/transactions', '/wallet']);

const NAV = [
  { to: '/', icon: House, label: 'nav.today' },
  { to: '/transactions', icon: ArrowLeftRight, label: 'nav.transactions' },
  { to: '/wallet', icon: Wallet, label: 'nav.wallet' },
  { to: '/debts', icon: CreditCard, label: 'nav.debts' },
  { to: '/salary', icon: Banknote, label: 'nav.salary' },
  { to: '/work', icon: Clock, label: 'nav.work' },
  { to: '/budget', icon: ChartPie, label: 'nav.budget' },
  { to: '/reports', icon: ChartColumnBig, label: 'nav.reports' },
  { to: '/journal', icon: BookOpen, label: 'nav.journal' },
  { to: '/settings', icon: Settings, label: 'nav.settings' },
] as const;

export function AppShell() {
  const { t } = useTranslation();
  const phone = usePhone();
  const prefs = usePreferences();
  const { ledgerId, signOut } = useSession();
  const { openQuick } = useEditor();
  const [palette, setPalette] = useState(false);
  const [menu, setMenu] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);
  useEffect(() => {
    preloadScreens();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing =
        e.target instanceof HTMLElement &&
        e.target.closest('input, textarea, select, [contenteditable]');
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPalette((open) => !open);
      } else if (e.key === '/' && !typing) {
        e.preventDefault();
        const quick = document.getElementById('quick-entry');
        if (quick && quick.getClientRects().length) quick.focus();
        else openQuick();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openQuick]);

  const HideIcon = prefs.hideAmounts ? EyeOff : Eye;
  const tabs = NAV.filter((item) => PHONE_TABS.has(item.to));
  const inMenu = NAV.filter((item) => !PHONE_TABS.has(item.to));
  const hideLabel = prefs.hideAmounts ? t('common.show') : t('common.hide');
  const demoBadge = ledgerId === 'demo' && (
    <span className="rounded-full bg-pen-soft px-2 py-0.5 text-xs font-medium text-pen">Demo</span>
  );

  return (
    <div className="min-h-dvh sm:grid sm:grid-cols-[76px_1fr] lg:grid-cols-[232px_1fr]">
      {!phone && (
        <aside className="sticky top-0 flex h-dvh flex-col border-r border-rule px-3 py-6 lg:px-4">
          <div className="flex items-center gap-2 px-2.5 max-lg:justify-center max-lg:px-0">
            <span className="font-display text-xl font-medium max-lg:hidden">{t('app.name')}</span>
            <span className="font-display text-2xl font-medium lg:hidden" aria-hidden>
              F
            </span>
            <span className="max-lg:hidden">
              <SyncBadge />
            </span>
          </div>
          <div className="mt-2 px-2.5 max-lg:hidden">{demoBadge}</div>
          <div className="mx-auto lg:hidden">
            <SyncBadge />
          </div>
          <nav aria-label={t('nav.menu')} className="mt-8 flex flex-col gap-1">
            {NAV.map(({ to, icon: Icon, label }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                title={t(label)}
                className={({ isActive }) =>
                  cn(
                    'flex h-11 items-center gap-3 rounded-xl px-3 text-[0.9375rem] font-medium transition-colors max-lg:justify-center',
                    isActive
                      ? 'bg-sunken text-ink'
                      : 'text-ink-2 hover:bg-sunken/60 hover:text-ink',
                  )
                }
              >
                <Icon className="size-5 shrink-0" strokeWidth={1.75} />
                <span className="max-lg:sr-only">{t(label)}</span>
              </NavLink>
            ))}
          </nav>
          {/* Two quiet icons instead of a row of labelled buttons; the theme lives in Settings. */}
          <div className="mt-auto flex items-center gap-1 px-1 max-lg:flex-col">
            <IconButton
              data-tour="hide"
              label={hideLabel}
              onClick={() => setPreferences({ hideAmounts: !prefs.hideAmounts })}
            >
              <HideIcon />
            </IconButton>
            <IconButton label={`${t('palette.actions')} (Ctrl K)`} onClick={() => setPalette(true)}>
              <CommandIcon />
            </IconButton>
            <IconButton label={t('settings.signOut')} onClick={signOut} className="lg:ml-auto">
              <LogOut />
            </IconButton>
          </div>
        </aside>
      )}

      {phone && (
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-rule bg-paper/90 px-4 backdrop-blur">
          <span className="flex items-center gap-1.5">
            <span className="font-display text-base font-medium whitespace-nowrap min-[400px]:text-lg">
              {t('app.name')}
            </span>
            {demoBadge}
            <SyncBadge />
          </span>
          <span className="flex items-center">
            <button
              type="button"
              data-tour="hide"
              aria-label={hideLabel}
              onClick={() => setPreferences({ hideAmounts: !prefs.hideAmounts })}
              className="grid size-10 place-items-center rounded-xl text-ink-2"
            >
              <HideIcon className="size-5" />
            </button>
            <button
              type="button"
              aria-label={t('palette.actions')}
              onClick={() => setPalette(true)}
              className="grid size-10 place-items-center rounded-xl text-ink-2"
            >
              <CommandIcon className="size-5" />
            </button>
          </span>
        </header>
      )}

      <main className="mx-auto w-full max-w-[88rem] px-4 pt-5 pb-28 sm:px-8 sm:pt-6 sm:pb-8 lg:px-10">
        <Suspense fallback={null}>
          <Outlet />
        </Suspense>
      </main>

      {phone && (
        <nav
          aria-label={t('nav.menu')}
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-rule bg-paper/95 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur"
        >
          {tabs.slice(0, 2).map((item) => (
            <TabLink key={item.to} {...item} />
          ))}
          <button
            type="button"
            data-tour="add-entry"
            aria-label={t('nav.add')}
            onClick={openQuick}
            className="mx-auto -mt-5 grid size-14 place-items-center rounded-2xl bg-pen text-pen-ink shadow-lift"
          >
            <Plus className="size-6" strokeWidth={2.25} />
          </button>
          {tabs.slice(2).map((item) => (
            <TabLink key={item.to} {...item} />
          ))}
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={menu}
            onClick={() => setMenu(true)}
            className={tabClass(menu || inMenu.some((item) => item.to === pathname))}
          >
            <Menu className="size-[1.35rem]" strokeWidth={1.75} />
            {t('nav.menu')}
          </button>
        </nav>
      )}
      {phone && (
        <Sheet open={menu} onOpenChange={setMenu} title={t('nav.menu')}>
          <ul className="grid grid-cols-2 gap-2">
            {inMenu.map(({ to, icon: Icon, label }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  onClick={() => setMenu(false)}
                  className={({ isActive }) =>
                    cn(menuClass, isActive ? 'bg-pen-soft text-pen' : 'bg-sunken text-ink')
                  }
                >
                  <Icon className="size-5 shrink-0" strokeWidth={1.75} />
                  {t(label)}
                </NavLink>
              </li>
            ))}
            <li>
              <button type="button" onClick={signOut} className={cn(menuClass, 'text-ink-2')}>
                <LogOut className="size-5 shrink-0" strokeWidth={1.75} />
                {t('settings.signOut')}
              </button>
            </li>
          </ul>
        </Sheet>
      )}

      <CommandPalette open={palette} onOpenChange={setPalette} />
      <News />
    </div>
  );
}

const menuClass =
  'flex h-14 w-full items-center gap-3 rounded-xl px-4 text-left text-[0.9375rem] font-medium';
const tabClass = (active: boolean) =>
  cn(
    'flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[0.6875rem] font-medium',
    active ? 'text-pen' : 'text-ink-3',
  );

function TabLink({ to, icon: Icon, label }: (typeof NAV)[number]) {
  const { t } = useTranslation();
  return (
    <NavLink to={to} end={to === '/'} className={({ isActive }) => tabClass(isActive)}>
      <Icon className="size-[1.35rem]" strokeWidth={1.75} />
      {t(label)}
    </NavLink>
  );
}

function IconButton({
  label,
  children,
  className,
  ...props
}: {
  label: string;
  children: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={cn(
        'grid size-10 place-items-center rounded-xl text-ink-3 transition-colors hover:bg-sunken hover:text-ink [&_svg]:size-[1.15rem]',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
