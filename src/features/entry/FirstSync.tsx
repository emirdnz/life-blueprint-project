import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSession } from '@/data/session';
import { Button } from '@/ui/Button';

/** A device that has just signed in: its copy of the ledger is on the way. */
export function FirstSync({ failed }: { failed: boolean }) {
  const { t } = useTranslation();
  const { syncer, signOut } = useSession();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 4_000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-5 px-6 text-center">
      <p role="status" className="text-ink-2">
        {t(failed ? 'entry.offline' : slow ? 'entry.waking' : 'sync.first')}
      </p>
      {failed && (
        <div className="flex gap-2">
          <Button variant="primary" onClick={() => void syncer?.sync()}>
            {t('sync.retry')}
          </Button>
          <Button onClick={signOut}>{t('settings.signOut')}</Button>
        </div>
      )}
    </main>
  );
}
