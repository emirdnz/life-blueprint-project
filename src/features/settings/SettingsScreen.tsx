import { Download, KeyRound, LogOut, RotateCcw, Trash2, Upload, Compass, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { setPreferences, usePreferences, type Theme } from '@/app/preferences';
import { ServerError } from '@/data/account';
import { findOldLedgers, type OldLedger } from '@/data/oldLedgers';
import { useSession } from '@/data/session';
import { useLedger, useLedgerActions } from '@/data/queries';
import { seedCategories } from '@/domain/categories';
import { CURRENCIES } from '@/domain/currencies';
import { todayIso } from '@/domain/dates';
import type { LedgerSnapshot } from '@/domain/types';
import { LOCALES, type Locale } from '@/i18n';
import { Button } from '@/ui/Button';
import { CategoryIcon } from '@/ui/CategoryIcon';
import { cn } from '@/ui/cn';
import { Select } from '@/ui/Field';
import { Segmented } from '@/ui/Segmented';
import { Switch } from '@/ui/Switch';
import { ScreenTitle } from '../shell/ScreenTitle';
import { SyncLine } from '../shell/SyncStatus';
import { replayTour } from '../tour/startTour';
import { PasswordSheet } from './PasswordSheet';

export function SettingsScreen() {
  const { t, i18n } = useTranslation();
  const prefs = usePreferences();
  const { ledgerId, signOut } = useSession();
  const { view } = useLedger();
  const actions = useLedgerActions();
  const navigate = useNavigate();
  const file = useRef<HTMLInputElement>(null);
  const hideId = useId();
  /** A file is held over the screen. */
  const [holding, setHolding] = useState(false);
  const [password, setPassword] = useState(false);
  const [old, setOld] = useState<OldLedger[]>([]);
  useEffect(() => {
    if (ledgerId === 'demo') return;
    findOldLedgers()
      .then(setOld)
      .catch((error: unknown) => console.warn('Older ledgers could not be read.', error));
  }, [ledgerId]);
  if (!view) return null;
  const ownCategories = view.categories.filter((c) => !c.key && !c.archived);
  const names = new Intl.DisplayNames([i18n.language], { type: 'currency' });

  const download = (snapshot: LedgerSnapshot) => {
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `life-blueprint-${todayIso()}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  /** Replaces the ledger on every device; says so when the server takes its time or is out of reach. */
  const replace = async (next: (before: LedgerSnapshot) => LedgerSnapshot, done: string) => {
    let waiting: string | number | undefined;
    const waking = setTimeout(() => {
      waiting = toast.loading(t('entry.waking'));
    }, 4_000);
    try {
      const before = await actions.replaceLedger(next);
      toast(done, {
        action: { label: t('tx.undo'), onClick: () => void actions.putBack(before) },
      });
    } catch (error) {
      console.warn('The ledger could not be replaced.', error);
      toast.error(t(error instanceof ServerError ? 'entry.offline' : 'entry.failed'));
    }
    clearTimeout(waking);
    if (waiting !== undefined) toast.dismiss(waiting);
  };

  const restore = async (picked: File) => {
    let snapshot: LedgerSnapshot;
    try {
      const { parseSnapshot } = await import('@/domain/schema');
      snapshot = parseSnapshot(await picked.text());
    } catch {
      toast.error(t('settings.importFailed'));
      return;
    }
    await replace(() => snapshot, t('settings.imported', { count: snapshot.transactions.length }));
  };

  const reset = () =>
    replace(
      (before) => ({ ...before, accounts: [], transactions: [], categories: seedCategories() }),
      t('settings.resetDone'),
    );

  return (
    <div
      className="flex flex-col gap-6"
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        setHolding(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHolding(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setHolding(false);
        const dropped = e.dataTransfer.files[0];
        if (dropped) void restore(dropped);
      }}
    >
      <ScreenTitle screen="settings" tour="settings">
        {t('settings.title')}
      </ScreenTitle>

      <div className="gap-x-14 lg:columns-2 [&>section]:mb-8 [&>section]:break-inside-avoid">
        <Group tour="look" title={t('settings.appearance')}>
          <Row label={t('settings.language')}>
            <Segmented
              size="sm"
              label={t('settings.language')}
              value={prefs.locale}
              onChange={(locale: Locale) => setPreferences({ locale })}
              options={(Object.keys(LOCALES) as Locale[]).map((l) => ({
                value: l,
                label: LOCALES[l].label,
              }))}
            />
          </Row>
          <Row label={t('settings.theme')}>
            <Segmented
              size="sm"
              label={t('settings.theme')}
              value={prefs.theme}
              onChange={(theme: Theme) => setPreferences({ theme })}
              options={(['system', 'light', 'dark'] as const).map((th) => ({
                value: th,
                label: t(`settings.themes.${th}`),
              }))}
            />
          </Row>
          <Row
            label={<label htmlFor={hideId}>{t('settings.hide')}</label>}
            hint={t('settings.hideHint')}
          >
            <Switch
              id={hideId}
              checked={prefs.hideAmounts}
              onCheckedChange={(hideAmounts) => setPreferences({ hideAmounts })}
            />
          </Row>
        </Group>

        <Group title={t('settings.ledger')}>
          <Row label={t('settings.currency')}>
            <Select
              aria-label={t('settings.currency')}
              value={view.currency}
              onChange={(e) => void actions.setCurrency(e.target.value)}
              className="h-10 w-56"
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c} · {names.of(c)}
                </option>
              ))}
            </Select>
          </Row>
        </Group>

        {ownCategories.length > 0 && (
          <Group title={t('settings.ownCategories')} hint={t('settings.ownCategoriesHint')}>
            <ul className="flex flex-wrap gap-1.5">
              {ownCategories.map((c) => (
                <li
                  key={c.id}
                  className="flex h-10 items-center gap-1.5 rounded-full border border-rule pl-1 text-sm"
                >
                  <CategoryIcon
                    icon={c.icon}
                    income={c.kind === 'income'}
                    className="size-7 [&_svg]:size-4"
                  />
                  {c.name}
                  <button
                    type="button"
                    aria-label={t('settings.removeCategory', { name: c.name })}
                    title={t('settings.removeCategory', { name: c.name })}
                    onClick={() => {
                      void actions.saveCategory({ ...c, archived: true });
                      toast(t('settings.categoryRemoved', { name: c.name }), {
                        action: {
                          label: t('tx.undo'),
                          onClick: () => void actions.saveCategory(c),
                        },
                      });
                    }}
                    className="grid size-9 place-items-center rounded-full text-ink-3 hover:text-loss"
                  >
                    <X className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          </Group>
        )}

        <Group tour="backup" title={t('settings.data')} hint={t('settings.dataHint')}>
          <div
            className={cn(
              'flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-dashed p-3 transition-colors',
              holding ? 'border-pen bg-pen-soft' : 'border-rule',
            )}
          >
            <Button onClick={() => void actions.exportSnapshot().then(download)}>
              <Download />
              {t('settings.export')}
            </Button>
            <Button onClick={() => file.current?.click()}>
              <Upload />
              {t('settings.import')}
            </Button>
            <input
              ref={file}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                if (picked) void restore(picked);
                e.target.value = '';
              }}
            />
            <span className="text-sm text-ink-3 max-sm:hidden">{t('settings.dropHint')}</span>
          </div>
          {old.map((ledger) => (
            <Row
              key={ledger.db}
              label={t('sync.oldData')}
              hint={[
                ledger.name,
                t('sync.oldCount', { count: ledger.snapshot.transactions.length }),
              ]
                .filter(Boolean)
                .join(' · ')}
            >
              <Button size="sm" onClick={() => download(ledger.snapshot)}>
                <Download />
                {t('settings.export')}
              </Button>
            </Row>
          ))}
        </Group>

        <Group
          tour="leave"
          title={ledgerId === 'demo' ? t('settings.demo') : t('settings.session')}
        >
          <SyncLine />
          <div className="flex flex-wrap gap-2">
            {ledgerId === 'demo' && (
              <Button
                onClick={() => void actions.resetDemo().then(() => toast(t('settings.demoReset')))}
              >
                <RotateCcw />
                {t('settings.resetDemo')}
              </Button>
            )}
            <Button onClick={() => replayTour(() => navigate('/'))}>
              <Compass />
              {t('settings.tour')}
            </Button>
            {ledgerId !== 'demo' && (
              <Button onClick={() => setPassword(true)}>
                <KeyRound />
                {t('settings.password')}
              </Button>
            )}
            <Button
              onClick={() => {
                // The next person to sign in starts on Today, not here.
                void navigate('/');
                signOut();
              }}
            >
              <LogOut />
              {t('settings.signOut')}
            </Button>
          </div>
          <p className="text-sm text-ink-3">{t('settings.signOutHint')}</p>
        </Group>

        {ledgerId !== 'demo' && (
          <Group title={t('settings.reset')} hint={t('settings.resetHint')}>
            <div>
              <Button variant="danger" className="ring-1 ring-loss/30" onClick={() => void reset()}>
                <Trash2 />
                {t('settings.reset')}
              </Button>
            </div>
          </Group>
        )}
      </div>

      <p className="text-sm text-ink-3">
        {t(ledgerId === 'demo' ? 'settings.privacyDemo' : 'settings.privacy')}
      </p>
      <PasswordSheet open={password} onClose={() => setPassword(false)} />
    </div>
  );
}

function Group({
  tour,
  title,
  hint,
  children,
}: {
  tour?: string;
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section data-tour={tour} className="flex flex-col gap-4">
      <div>
        <h2 className="text-[0.9375rem] font-medium">{title}</h2>
        {hint && <p className="mt-1 text-sm text-ink-3">{hint}</p>}
      </div>
      <div className="flex flex-col gap-4 border-t border-rule pt-4">{children}</div>
    </section>
  );
}

function Row({ label, hint, children }: { label: ReactNode; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
      <div>
        <div className="text-[0.9375rem]">{label}</div>
        {hint && <p className="text-sm text-ink-3">{hint}</p>}
      </div>
      {children}
    </div>
  );
}
