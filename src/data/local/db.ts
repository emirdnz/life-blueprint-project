import Dexie, { type EntityTable, type Table } from 'dexie';
import type { Account, Category, LedgerMeta, Transaction } from '@/domain/types';
import type { RecordKind } from '../sync/protocol';

interface MetaRow {
  key: 'ledger';
  value: LedgerMeta;
}

/** A record changed on this device that the server has not confirmed. Its data is read when it is sent. */
export interface OutboxRow {
  kind: RecordKind;
  id: string;
  at: string;
  /** The revision this device had reached when the change was made. */
  seen: number;
  /** New on every change, so an edit made while the last one is being sent is not taken as sent. */
  stamp: string;
}

/** How far this device has followed the server. No row: it has never synced. */
export interface CursorRow {
  key: 'cursor';
  ledger: string;
  rev: number;
  /** When the last sync finished. */
  at: string;
}

export class LedgerDb extends Dexie {
  meta!: EntityTable<MetaRow, 'key'>;
  accounts!: EntityTable<Account, 'id'>;
  categories!: EntityTable<Category, 'id'>;
  transactions!: EntityTable<Transaction, 'id'>;
  outbox!: Table<OutboxRow, [RecordKind, string]>;
  cursor!: EntityTable<CursorRow, 'key'>;

  constructor(name: string) {
    super(name);
    this.version(1).stores({
      meta: 'key',
      accounts: 'id, order',
      categories: 'id, order',
      transactions: 'id, date, accountId, status',
    });
    this.version(2).stores({ outbox: '[kind+id]', cursor: 'key' });
  }
}
