import type { LedgerDb } from '../local/db';
import { syncLedger, type Send } from './sync';

export interface SyncState {
  /** This device has the server's ledger, at least once. */
  synced: boolean;
  /** When the last sync finished. */
  at: string | undefined;
  /** Changes the server has not confirmed yet. */
  waiting: number;
  /** The last try did not get through. */
  failed: boolean;
}

/** After a failed try, while something is waiting. Then it rests until the next sign of life. */
const RETRIES = [5_000, 15_000, 30_000, 60_000];
/** Looking at the app or touching it asks for news at most this often. */
const FRESH_FOR = 60_000;
/** The same, while changes are waiting to be sent. */
const PAUSE = 5_000;

/**
 * Decides when to sync: on opening, when the app comes to the front or is used after a pause, when the
 * connection returns and after every change. There is no timer that asks again and again: an open tab
 * would keep the free server awake all month.
 */
export function createSyncer({
  db,
  send,
  onNews,
  onError,
}: {
  db: LedgerDb;
  send: Send;
  /** The ledger on this device may have changed. */
  onNews: () => Promise<unknown>;
  onError: (error: unknown) => void;
}) {
  let state: SyncState = { synced: false, at: undefined, waiting: 0, failed: false };
  const listeners = new Set<() => void>();
  let running: Promise<boolean> | undefined;
  let again = false;
  let stopped = false;
  let tries = 0;
  let lastTry = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const publish = async (failed: boolean) => {
    const [cursor, waiting] = await Promise.all([db.cursor.get('cursor'), db.outbox.count()]);
    state = { synced: cursor !== undefined, at: cursor?.at, waiting, failed };
    listeners.forEach((listener) => listener());
  };

  const run = async (): Promise<boolean> => {
    clearTimeout(timer);
    let ok: boolean;
    do {
      again = false;
      lastTry = Date.now();
      try {
        await syncLedger(db, send);
        tries = 0;
        ok = true;
      } catch (error) {
        ok = false;
        onError(error);
      }
      // Also when nothing came or it failed half way: another tab, or the first part, may have
      // brought something.
      await onNews();
      await publish(!ok);
    } while (again && ok);
    // Right after the last look at `again`, so a change saved from now on starts a run of its own.
    running = undefined;
    if (!ok && !stopped && (state.waiting > 0 || !state.synced)) {
      const delay = RETRIES[tries];
      tries += 1;
      if (delay) timer = setTimeout(() => void sync(), delay);
    }
    return ok;
  };

  /** True when this device and the server agree. Never throws. */
  const sync = (): Promise<boolean> => {
    if (running) again = true;
    else running = run();
    return running;
  };

  const signOfLife = () => {
    if (document.visibilityState !== 'visible') return;
    if (running || Date.now() - lastTry < (state.waiting > 0 ? PAUSE : FRESH_FOR)) return;
    tries = 0;
    void sync();
  };
  const online = () => {
    tries = 0;
    void sync();
  };

  return {
    sync,
    /** A change was saved on this device. */
    changed() {
      tries = 0;
      void publish(state.failed);
      if (!stopped) void sync();
    },
    start() {
      stopped = false;
      void publish(false);
      void sync();
      document.addEventListener('visibilitychange', signOfLife);
      window.addEventListener('focus', signOfLife);
      window.addEventListener('pointerdown', signOfLife);
      window.addEventListener('online', online);
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', signOfLife);
      window.removeEventListener('focus', signOfLife);
      window.removeEventListener('pointerdown', signOfLife);
      window.removeEventListener('online', online);
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    read: () => state,
  };
}

export type Syncer = ReturnType<typeof createSyncer>;
