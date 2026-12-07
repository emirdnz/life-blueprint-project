import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { changePassword, ServerError } from '@/data/account';
import { MIN_PASSWORD } from '@/domain/username';
import { Button } from '@/ui/Button';
import { Field, Input } from '@/ui/Field';
import { Sheet } from '@/ui/Sheet';

/** Change the account's password. The other devices sign in again with the new one. */
export function PasswordSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={t('settings.password')}
      description={t('entry.passwordHint', { count: MIN_PASSWORD })}
    >
      {open && <PasswordForm onDone={onClose} />}
    </Sheet>
  );
}

const PROBLEMS = {
  wrong: 'settings.passwordWrong',
  wait: 'entry.wait',
  offline: 'entry.offline',
  failed: 'entry.failed',
} as const;

function PasswordForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({ current: '', next: '', again: '' });
  const [touched, setTouched] = useState(false);
  const [problem, setProblem] = useState<keyof typeof PROBLEMS | null>(null);
  const [busy, setBusy] = useState(false);
  const short = form.next.length < MIN_PASSWORD;
  const different = form.next !== form.again;

  const save = async () => {
    setTouched(true);
    if (busy || short || different) return;
    setBusy(true);
    try {
      await changePassword(form.current, form.next);
      toast(t('settings.passwordChanged'));
      onDone();
    } catch (error) {
      console.warn('The password could not be changed.', error);
      const refusal = error instanceof ServerError ? error.refusal : 'failed';
      setProblem(refusal in PROBLEMS ? (refusal as keyof typeof PROBLEMS) : 'failed');
    }
    setBusy(false);
  };

  const field = (
    key: keyof typeof form,
    label: string,
    error: string | undefined,
    autoComplete: string,
  ) => (
    <Field label={label} error={error}>
      {(id) => (
        <Input
          id={id}
          type="password"
          autoComplete={autoComplete}
          autoFocus={key === 'current'}
          value={form[key]}
          onChange={(e) => {
            setForm((f) => ({ ...f, [key]: e.target.value }));
            setProblem(null);
          }}
        />
      )}
    </Field>
  );

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      {field(
        'current',
        t('settings.passwordCurrent'),
        problem ? t(PROBLEMS[problem]) : undefined,
        'current-password',
      )}
      {field(
        'next',
        t('settings.passwordNew'),
        touched && short ? t('entry.short', { count: MIN_PASSWORD }) : undefined,
        'new-password',
      )}
      {field(
        'again',
        t('entry.again'),
        touched && !short && different ? t('entry.different') : undefined,
        'new-password',
      )}
      <Button type="submit" variant="primary" disabled={busy} className="ml-auto min-w-32">
        {t('tx.save')}
      </Button>
    </form>
  );
}
