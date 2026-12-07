import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePreferences } from '@/app/preferences';
import { ServerError } from '@/data/account';
import { findOldLedgers, type OldLedger } from '@/data/oldLedgers';
import { useSession } from '@/data/session';
import { useLedgerActions } from '@/data/queries';
import { CURRENCIES } from '@/domain/currencies';
import { parseAmount } from '@/domain/money';
import type { Minor } from '@/domain/types';
import { Button } from '@/ui/Button';
import { Field, Input, Select } from '@/ui/Field';
import { LanguageSwitch } from './LanguageSwitch';

/** The three ways people pay. A ledger starts with all of them, so "kk market 350" works at once. */
const FIRST = ['cash', 'bank', 'card'] as const;
type First = (typeof FIRST)[number];

/** One question — what is in your pocket, bank and card today — and the ledger is ready. */
export function SetupScreen() {
  const { t, i18n } = useTranslation();
  const { locale } = usePreferences();
  const { signOut } = useSession();
  const actions = useLedgerActions();
  const [currency, setCurrency] = useState(locale === 'tr' ? 'TRY' : 'USD');
  const [texts, setTexts] = useState<Record<First, string>>({ cash: '', bank: '', card: '' });
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<'waking' | 'offline' | 'failed' | null>(null);
  const [old, setOld] = useState<OldLedger[]>([]);
  useEffect(() => {
    findOldLedgers()
      .then(setOld)
      .catch((error: unknown) => console.warn('Older ledgers could not be read.', error));
  }, []);
  const names = new Intl.DisplayNames([i18n.language], { type: 'currency' });
  const amountOf = (kind: First) => (texts[kind].trim() ? parseAmount(texts[kind]) : 0);

  /** Starting asks the server first, so a second click could otherwise start it twice. */
  const once = async (work: Promise<unknown>) => {
    setBusy(true);
    setNote(null);
    const waking = setTimeout(() => setNote('waking'), 4_000);
    try {
      await work;
      setNote(null);
    } catch (error) {
      console.warn('The ledger could not be started.', error);
      setNote(error instanceof ServerError ? 'offline' : 'failed');
    }
    clearTimeout(waking);
    setBusy(false);
  };

  const start = () => {
    setTouched(true);
    const accounts = FIRST.map((kind) => {
      const amount = amountOf(kind);
      // A card's debt is typed as a plain number; the ledger keeps it below zero.
      const balance = amount === null ? null : kind === 'card' ? 0 - Math.abs(amount) : amount;
      return { kind, name: t(`accounts.kinds.${kind}`), balance };
    });
    const ready = accounts.filter((a): a is typeof a & { balance: Minor } => a.balance !== null);
    if (ready.length === accounts.length) {
      void once(actions.createLedger({ currency, accounts: ready }));
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col px-5 py-6">
      <header className="flex items-center justify-between">
        <span className="font-display text-xl font-medium">{t('app.name')}</span>
        <LanguageSwitch />
      </header>
      <main className="flex flex-1 flex-col justify-center py-10">
        <h1 className="font-display text-4xl font-medium">{t('setup.title')}</h1>
        {old.map((ledger) => (
          <div
            key={ledger.db}
            className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rule bg-surface p-4"
          >
            <div>
              <div className="font-medium">{t('sync.oldName')}</div>
              <p className="text-sm text-ink-3">
                {[ledger.name, t('sync.oldCount', { count: ledger.snapshot.transactions.length })]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
            <Button
              variant="primary"
              disabled={busy}
              onClick={() => void once(actions.moveIn(ledger))}
            >
              {t('sync.oldUse')}
            </Button>
          </div>
        ))}
        {old.length > 0 && <p className="mt-6 text-sm text-ink-3">{t('sync.oldOr')}</p>}
        <p className="mt-2 text-ink-3">{t('setup.lead')}</p>
        <form
          className="mt-8 flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            start();
          }}
        >
          <Field label={t('setup.currency')}>
            {(id) => (
              <Select id={id} value={currency} onChange={(e) => setCurrency(e.target.value)}>
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c} · {names.of(c)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            {FIRST.map((kind) => (
              <Field
                key={kind}
                label={t(`setup.${kind}`)}
                error={touched && amountOf(kind) === null ? t('tx.amountInvalid') : undefined}
              >
                {(id) => (
                  <Input
                    id={id}
                    inputMode="decimal"
                    className="amount"
                    value={texts[kind]}
                    placeholder="0"
                    onChange={(e) => setTexts((all) => ({ ...all, [kind]: e.target.value }))}
                  />
                )}
              </Field>
            ))}
          </div>
          <Button
            type="submit"
            variant={old.length ? 'secondary' : 'primary'}
            disabled={busy}
            className="mt-2"
          >
            {t('setup.start')}
          </Button>
          {note && (
            <p role="status" className="text-center text-sm text-ink-2">
              {t(`entry.${note}`)}
            </p>
          )}
          <Button variant="ghost" onClick={signOut}>
            {t('setup.back')}
          </Button>
        </form>
      </main>
    </div>
  );
}
