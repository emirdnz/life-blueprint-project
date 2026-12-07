import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { RouterProvider } from 'react-router';
import { Toaster } from 'sonner';
import { LedgerProvider } from '@/data/ledger';
import { useSession, useSyncState } from '@/data/session';
import { useLedger } from '@/data/queries';
import { EntryScreen } from '@/features/entry/EntryScreen';
import { FirstSync } from '@/features/entry/FirstSync';
import { SetupScreen } from '@/features/entry/SetupScreen';
import { EditorProvider } from '@/features/transactions/editor';
import i18n from '@/i18n';
import { useMediaQuery, usePhone } from '@/ui/useMediaQuery';
import { usePreferences } from './preferences';
import { router } from './router';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <LedgerProvider>
        <Appearance />
        <Gate />
      </LedgerProvider>
    </QueryClientProvider>
  );
}

/** Keeps <html> in step with the preferences: theme, private mode, language. */
function Appearance() {
  const { theme, hideAmounts, locale } = usePreferences();
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)');
  const phone = usePhone();
  const dark = theme === 'dark' || (theme === 'system' && systemDark);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = dark ? 'dark' : 'light';
    if (hideAmounts) root.dataset.hideAmounts = '';
    else delete root.dataset.hideAmounts;
    root.lang = locale;
    if (i18n.resolvedLanguage !== locale) void i18n.changeLanguage(locale);
  }, [dark, hideAmounts, locale]);

  return (
    <Toaster
      theme={dark ? 'dark' : 'light'}
      position={phone ? 'top-center' : 'bottom-right'}
      offset={phone ? 64 : 24}
      toastOptions={{
        classNames: {
          toast: 'bg-surface! text-ink! border-rule! rounded-2xl! shadow-lift! font-sans!',
          description: 'text-ink-3!',
          actionButton: 'bg-pen! text-pen-ink! rounded-lg! font-medium!',
        },
      }}
    />
  );
}

function Gate() {
  const { ledgerId } = useSession();
  if (!ledgerId) return <EntryScreen />;
  return <OpenLedger />;
}

function OpenLedger() {
  const { t } = useTranslation();
  const { view, isError } = useLedger();
  const sync = useSyncState();
  if (isError) {
    return (
      <p className="mx-auto max-w-md px-6 py-24 text-center text-ink-2">{t('common.error')}</p>
    );
  }
  if (!view) {
    return (
      <p className="py-24 text-center text-sm text-ink-3" aria-live="polite">
        {t('common.loading')}
      </p>
    );
  }
  // A new device waits for the ledger instead of offering to start a second one.
  if (!view.hasLedger && sync && !sync.synced) return <FirstSync failed={sync.failed} />;
  if (!view.hasLedger) return <SetupScreen />;
  return (
    <EditorProvider>
      <RouterProvider router={router} />
    </EditorProvider>
  );
}
