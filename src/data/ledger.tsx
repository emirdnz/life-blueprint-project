import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import i18n from '@/i18n';
import { endSession, forgetAccount, readAccount, sendSync, ServerError } from './account';
import type { LedgerId } from './repository';
import {
  currentSyncer,
  databaseFor,
  initialLedger,
  seedDemo,
  SESSION_KEY,
  SessionContext,
  setCurrentSyncer,
} from './session';
import { createSyncer } from './sync/syncer';

export function LedgerProvider({ children }: { children: ReactNode }) {
  const [ledgerId, setLedgerId] = useState<LedgerId | null>(initialLedger);
  const queryClient = useQueryClient();

  const signIn = useCallback(
    async (id: LedgerId) => {
      if (id === 'demo') await seedDemo();
      localStorage.setItem(SESSION_KEY, id);
      await queryClient.invalidateQueries({ queryKey: ['ledger', id] });
      setLedgerId(id);
    },
    [queryClient],
  );

  const leave = useCallback(() => {
    localStorage.removeItem(SESSION_KEY);
    // Their amounts and their Undo belong to the person who leaves.
    toast.dismiss();
    history.replaceState(null, '', '/');
    queryClient.removeQueries({ queryKey: ['ledger'] });
    setLedgerId(null);
  }, [queryClient]);

  const online = useMemo(() => {
    const account = ledgerId && ledgerId !== 'demo' ? readAccount() : undefined;
    if (!ledgerId || !account) return undefined;
    const syncer = createSyncer({
      db: databaseFor(ledgerId),
      send: (request) => sendSync(account, request),
      onNews: () => queryClient.invalidateQueries({ queryKey: ['ledger', ledgerId] }),
      onError: (error) => {
        console.warn('Syncing did not work this time.', error);
        const ended = error instanceof ServerError && error.refusal === 'signed-out';
        if (!ended || currentSyncer() !== syncer) return;
        // The password changed elsewhere, or this device was away too long. Its records stay here.
        if (readAccount()?.token === account.token) forgetAccount();
        leave();
        toast(i18n.t('sync.signedOut'));
      },
    });
    return { syncer, account };
  }, [ledgerId, leave, queryClient]);
  const syncer = online?.syncer;

  useEffect(() => {
    if (!syncer) return;
    setCurrentSyncer(syncer);
    syncer.start();
    return () => {
      syncer.stop();
      setCurrentSyncer(undefined);
    };
  }, [syncer]);

  const signOut = useCallback(() => {
    if (online) {
      online.syncer.stop();
      forgetAccount();
      // What is still waiting goes out first; without a connection it waits here for the next sign-in.
      void online.syncer
        .sync()
        .then(() => endSession(online.account))
        .catch((error: unknown) => console.warn('The server was not told about leaving.', error));
    }
    leave();
  }, [leave, online]);

  const value = useMemo(
    () => ({ ledgerId, syncer, signIn, signOut }),
    [ledgerId, syncer, signIn, signOut],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
