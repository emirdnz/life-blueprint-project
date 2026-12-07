import { createContext, useContext, useSyncExternalStore } from 'react';
import { readPreferences } from '@/app/preferences';
import { todayIso } from '@/domain/dates';
import { demoLedger } from '@/domain/demo';
import { ledgerOf, readAccount } from './account';
import { LedgerDb } from './local/db';
import { createLocalRepository, dbNameOf } from './local/localRepository';
import type { LedgerId, LedgerRepository } from './repository';
import type { Syncer, SyncState } from './sync/syncer';

export const SESSION_KEY = 'fd.ledger';
const stores = new Map<LedgerId, { db: LedgerDb; repository: LedgerRepository }>();

/** The one that keeps the open ledger in step with the server; the demo has none. */
let activeSyncer: Syncer | undefined;
export const currentSyncer = () => activeSyncer;
export const setCurrentSyncer = (syncer: Syncer | undefined) => {
  activeSyncer = syncer;
};

function storeFor(id: LedgerId) {
  let store = stores.get(id);
  if (!store) {
    const db = new LedgerDb(dbNameOf(id));
    store = { db, repository: createLocalRepository(id, db, () => activeSyncer?.changed()) };
    stores.set(id, store);
  }
  return store;
}

export const repositoryFor = (id: LedgerId): LedgerRepository => storeFor(id).repository;
export const databaseFor = (id: LedgerId): LedgerDb => storeFor(id).db;

/** Fresh demo data, dated around today, in the visitor's language. */
export async function seedDemo(): Promise<void> {
  await repositoryFor('demo').replaceWith(demoLedger(todayIso(), readPreferences().locale));
}

/** `?demo` in the address opens the demo straight away (handy for a link in the README). */
export function initialLedger(): LedgerId | null {
  if (new URLSearchParams(globalThis.location?.search).has('demo')) return 'demo';
  const stored = globalThis.localStorage?.getItem(SESSION_KEY);
  if (stored === 'demo') return stored;
  const account = readAccount();
  return account && stored === ledgerOf(account) ? ledgerOf(account) : null;
}

export interface SessionValue {
  ledgerId: LedgerId | null;
  syncer: Syncer | undefined;
  signIn: (id: LedgerId) => Promise<void>;
  signOut: () => void;
}

export const SessionContext = createContext<SessionValue | null>(null);

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside <LedgerProvider>');
  return value;
}

/** The open ledger. Only valid inside the signed-in app. */
export function useLedgerId(): LedgerId {
  const { ledgerId } = useSession();
  if (!ledgerId) throw new Error('No ledger is open');
  return ledgerId;
}

const never = () => () => {};
const nothing = () => undefined;

/** How the open ledger stands with the server; undefined in the demo. */
export function useSyncState(): SyncState | undefined {
  const { syncer } = useSession();
  return useSyncExternalStore<SyncState | undefined>(
    syncer?.subscribe ?? never,
    syncer?.read ?? nothing,
  );
}
