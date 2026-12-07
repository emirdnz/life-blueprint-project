import { CloudOff, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { readAccount } from '@/data/account';
import { useSession, useSyncState } from '@/data/session';
import type { SyncState } from '@/data/sync/syncer';
import { LOCALES } from '@/i18n';
import { usePreferences } from '@/app/preferences';
import { Button } from '@/ui/Button';

function useSyncText() {
  const { t } = useTranslation();
  const { locale } = usePreferences();
  return (state: SyncState) => {
    if (state.waiting > 0) return t('sync.waiting', { count: state.waiting });
    const when = state.at
      ? new Intl.DateTimeFormat(LOCALES[locale].intl, {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        }).format(new Date(state.at))
      : '—';
    return t(state.failed ? 'sync.offline' : 'sync.done', { when });
  };
}

/** Shows up beside the app's name only while the server cannot be reached; a click tries again. */
export function SyncBadge() {
  const { syncer } = useSession();
  const state = useSyncState();
  const text = useSyncText();
  if (!state?.failed) return null;
  return (
    <button
      type="button"
      title={text(state)}
      aria-label={text(state)}
      onClick={() => void syncer?.sync()}
      className="grid size-8 place-items-center rounded-lg text-ink-3 hover:bg-sunken hover:text-ink"
    >
      <CloudOff className="size-4" />
    </button>
  );
}

/** Who is signed in, and how this device stands with the server. Nothing in the demo. */
export function SyncLine() {
  const { t } = useTranslation();
  const { syncer } = useSession();
  const state = useSyncState();
  const text = useSyncText();
  if (!state) return null;
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <div className="truncate text-[0.9375rem]">{readAccount()?.name}</div>
        <p role="status" className="text-sm text-ink-3">
          {text(state)}
        </p>
      </div>
      <Button
        size="icon"
        variant="ghost"
        title={t('sync.now')}
        aria-label={t('sync.now')}
        onClick={() => void syncer?.sync()}
      >
        <RefreshCw />
      </Button>
    </div>
  );
}
