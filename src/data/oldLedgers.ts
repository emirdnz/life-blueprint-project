import Dexie from 'dexie';
import type { LedgerSnapshot } from '@/domain/types';
import { LedgerDb } from './local/db';
import { createLocalRepository } from './local/localRepository';

/**
 * Before there was a server every device kept a ledger of its own, behind a name picked on that device.
 * Those ledgers are only read here, never changed or deleted: one can become the account's ledger, the
 * others can be downloaded.
 */
export interface OldLedger {
  db: string;
  /** Empty for a ledger from before there were names. */
  name: string;
  snapshot: LedgerSnapshot;
}

const USERS = 'fd.users';
const MOVED = 'fd.movedLedgers';

function readList(key: string): unknown[] {
  try {
    const stored: unknown = JSON.parse(globalThis.localStorage?.getItem(key) ?? '[]');
    return Array.isArray(stored) ? stored : [];
  } catch (error) {
    console.warn(`${key} could not be read.`, error);
    return [];
  }
}

function candidates(): Array<Pick<OldLedger, 'db' | 'name'>> {
  const named = readList(USERS).flatMap((user) => {
    const { name, ledger } = (user ?? {}) as { name?: unknown; ledger?: unknown };
    if (typeof name !== 'string' || typeof ledger !== 'string') return [];
    const own = ledger === 'personal' ? '' : `-${ledger.replace(/^user:/, '')}`;
    return [{ db: `finans-defterim${own}`, name }];
  });
  const nameless = { db: 'finans-defterim', name: '' };
  return named.some((l) => l.db === nameless.db) ? named : [...named, nameless];
}

/** Ledgers with records that have not moved to an account yet, the fullest first. */
export async function findOldLedgers(): Promise<OldLedger[]> {
  const moved = readList(MOVED);
  const found: OldLedger[] = [];
  for (const { db: name, ...rest } of candidates()) {
    if (moved.includes(name) || !(await Dexie.exists(name))) continue;
    const db = new LedgerDb(name);
    try {
      const snapshot = await createLocalRepository('demo', db).exportSnapshot();
      if (snapshot.accounts.length) found.push({ db: name, ...rest, snapshot });
    } finally {
      db.close();
    }
  }
  return found.sort((a, b) => b.snapshot.transactions.length - a.snapshot.transactions.length);
}

export const markMoved = (ledger: OldLedger) =>
  localStorage.setItem(MOVED, JSON.stringify([...readList(MOVED), ledger.db]));
