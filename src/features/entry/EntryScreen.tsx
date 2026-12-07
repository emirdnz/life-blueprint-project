import { ArrowRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ledgerOf, ServerError, setUpAccount, signInWith } from '@/data/account';
import { useSession } from '@/data/session';
import { formatMoney } from '@/domain/money';
import { cleanName, MIN_PASSWORD } from '@/domain/username';
import { Button } from '@/ui/Button';
import { Field, Input } from '@/ui/Field';
import { LanguageSwitch } from './LanguageSwitch';

const PROBLEMS = [
  'wrong',
  'wait',
  'offline',
  'code',
  'name',
  'noName',
  'short',
  'different',
  'failed',
] as const;
type Problem = (typeof PROBLEMS)[number];

/** The server's word for a missing account is `name`; here that means an empty field. */
const problemOf = (error: unknown): Problem => {
  if (!(error instanceof ServerError)) return 'failed';
  if (error.refusal === 'name') return 'noName';
  return PROBLEMS.find((p) => p === error.refusal) ?? 'failed';
};

/**
 * `/#kur=<code>`, the owner's setup link: it opens the account once, or gives it a new password. The
 * part after `#` never leaves the browser, so the code does not end up in a server's log.
 */
const setupCode = () => {
  const code = /^#kur=(.+)$/.exec(window.location.hash)?.[1] ?? '';
  try {
    return decodeURIComponent(code);
  } catch {
    // A lone "%" is part of the code itself.
    return code;
  }
};

/** A server that has not answered by now is waking up. */
const SLOW = 4_000;

/**
 * The front door: sign in, or look around with "demo / demo". There is no sign-up: the one account is
 * opened with the setup link.
 */
export function EntryScreen() {
  const { t } = useTranslation();
  const { signIn } = useSession();
  const [code, setCode] = useState(setupCode);
  const creating = code !== '';
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);

  // The setup link may be pasted into a tab where this page is already open.
  useEffect(() => {
    const read = () => setCode(setupCode());
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);

  const open = async () => {
    const name = cleanName(username);
    // `demo` / `demo` is public on purpose and never asks the server.
    if (name === 'demo' && password === 'demo') return signIn('demo');
    if (!name || !password || name === 'demo') return setProblem('wrong');
    await signIn(ledgerOf(await signInWith(name, password)));
  };
  const create = async () => {
    const name = cleanName(username);
    if (!name || name === 'demo') return setProblem('name');
    if (password.length < MIN_PASSWORD) return setProblem('short');
    if (password !== again) return setProblem('different');
    const account = await setUpAccount(code, name, password);
    history.replaceState(null, '', '/');
    await signIn(ledgerOf(account));
  };
  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    const waking = setTimeout(() => setSlow(true), SLOW);
    try {
      await (creating ? create() : open());
    } catch (error) {
      console.warn('Signing in failed.', error);
      setProblem(problemOf(error));
    }
    clearTimeout(waking);
    setSlow(false);
    setBusy(false);
  };
  const toSignIn = () => {
    history.replaceState(null, '', '/');
    setCode('');
    setPassword('');
    setAgain('');
    setProblem(null);
  };

  const message = problem && t(`entry.${problem}`, { name: username.trim(), count: MIN_PASSWORD });
  const aboutName = problem === 'noName' || problem === 'name';

  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-5 py-6 sm:px-10">
      <header className="flex items-center justify-between">
        <span className="font-display text-xl font-medium">{t('app.name')}</span>
        <LanguageSwitch />
      </header>

      <main className="grid flex-1 items-center gap-12 py-10 lg:grid-cols-[1.15fr_1fr] lg:gap-20 lg:py-4">
        <section aria-labelledby="entry-lead">
          <h1
            id="entry-lead"
            className="max-w-xl font-display text-[2.35rem] leading-[1.12] font-medium tracking-tight sm:text-5xl"
          >
            {t('entry.lead')}
          </h1>
          <Preview />
        </section>

        <section className="w-full max-w-md rounded-3xl border border-rule bg-surface p-6 shadow-lift sm:p-8 lg:justify-self-end">
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <Field label={t('entry.username')} error={aboutName ? message : undefined}>
              {(id) => (
                <Input
                  id={id}
                  autoComplete="username"
                  autoCapitalize="none"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    setProblem(null);
                  }}
                />
              )}
            </Field>
            <Field
              label={t('entry.password')}
              hint={creating ? t('entry.passwordHint', { count: MIN_PASSWORD }) : undefined}
              error={message && !aboutName && problem !== 'different' ? message : undefined}
            >
              {(id) => (
                <Input
                  id={id}
                  type="password"
                  autoComplete={creating ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setProblem(null);
                  }}
                />
              )}
            </Field>
            {creating && (
              <Field label={t('entry.again')} error={problem === 'different' ? message : undefined}>
                {(id) => (
                  <Input
                    id={id}
                    type="password"
                    autoComplete="new-password"
                    value={again}
                    onChange={(e) => {
                      setAgain(e.target.value);
                      setProblem(null);
                    }}
                  />
                )}
              </Field>
            )}
            <Button type="submit" variant="primary" disabled={busy} className="mt-1">
              {t(creating ? 'entry.create' : 'entry.signIn')}
              <ArrowRight />
            </Button>
            {slow && (
              <p role="status" className="text-center text-sm text-ink-3">
                {t('entry.waking')}
              </p>
            )}
            {!creating && (
              <button
                type="button"
                onClick={() => {
                  setUsername('demo');
                  setPassword('demo');
                  setProblem(null);
                }}
                className="rounded-lg py-1 text-sm text-pen hover:underline"
              >
                {t('entry.demoHint')}
              </button>
            )}
          </form>
          <div className="my-6 border-t border-rule" />
          {creating && (
            <Button className="mb-4 w-full" onClick={toSignIn}>
              {t('entry.signIn')}
            </Button>
          )}
          <p className="text-center text-sm text-ink-3">{t('entry.privacy')}</p>
        </section>
      </main>
    </div>
  );
}

/** A still from the app itself: the answer sentence and the 30-day line. */
function Preview() {
  const { t, i18n } = useTranslation();
  const tr = i18n.resolvedLanguage === 'tr';
  const amount = formatMoney(tr ? 124000 : 8600, {
    currency: tr ? 'TRY' : 'USD',
    locale: tr ? 'tr-TR' : 'en-US',
  });
  return (
    <div aria-hidden className="mt-10 max-w-md rounded-3xl border border-rule bg-surface/70 p-6">
      <p className="font-display text-lg text-ink-2">{t('today.salaryIn', { count: 5 })}</p>
      <p className="mt-2 text-sm text-ink-3">{t('today.canSpend')}</p>
      <p className="mt-1 font-display text-5xl font-medium tracking-tight">{amount}</p>
      <svg viewBox="0 0 320 70" aria-hidden className="mt-5 w-full overflow-visible">
        <defs>
          <linearGradient id="entry-wash" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--pen)" stopOpacity={0.2} />
            <stop offset="100%" stopColor="var(--pen)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <path
          d="M2 18H44C58 18 58 30 72 30H88C96 30 96 24 104 24H138C150 24 150 52 162 52H204C214 52 214 8 224 8H318V68H2Z"
          fill="url(#entry-wash)"
        />
        <path
          d="M2 18H44C58 18 58 30 72 30H88C96 30 96 24 104 24H138C150 24 150 52 162 52H204C214 52 214 8 224 8H318"
          fill="none"
          className="stroke-pen"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <circle cx="162" cy="52" r="4" className="fill-spend stroke-surface" strokeWidth="2" />
        <circle cx="224" cy="8" r="4" className="fill-gain stroke-surface" strokeWidth="2" />
      </svg>
    </div>
  );
}
