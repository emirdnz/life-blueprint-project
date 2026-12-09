/**
 * What devices and the server say to each other. The server keeps every record as it is, without
 * looking inside, so a new field in the app needs no change on the server.
 */
export const RECORD_KINDS = [
  'ledger',
  'account',
  'category',
  'transaction',
  'budget',
  'goal',
  'salary',
  'workday',
  'note',
] as const;
export type RecordKind = (typeof RECORD_KINDS)[number];

export interface SyncRecord {
  kind: RecordKind;
  id: string;
  /** `null`: deleted. The deletion is kept, so it reaches the other devices too. */
  data: unknown;
}

export interface SyncChange extends SyncRecord {
  /** When the device made the change. */
  at: string;
  /** The last revision the device had seen when it made the change. */
  seen: number;
}

export interface SyncRequest {
  /** The server ledger this device last talked to; empty on the first sync. */
  ledger: string;
  /** The last revision this device has seen. */
  since: number;
  changes: SyncChange[];
}

export type SyncResponse =
  /** The server does not know this device's past (a new or restored database): send everything. */
  | { ledger: string; reset: true }
  | { ledger: string; reset: false; rev: number; records: SyncRecord[] };

/** More changes than this are sent in several requests. */
export const MAX_CHANGES = 2000;
