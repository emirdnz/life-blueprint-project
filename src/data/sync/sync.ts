import type { LedgerDb, OutboxRow } from '../local/db';
import { MAX_CHANGES, type SyncRequest, type SyncResponse } from './protocol';
import { pickRecords, readRecords, writeRecords } from './records';

export type Send = (request: SyncRequest) => Promise<SyncResponse>;

const LONG_AGO = new Date(0).toISOString();

const allTables = (db: LedgerDb) => [
  db.meta,
  db.accounts,
  db.categories,
  db.transactions,
  db.outbox,
  db.cursor,
];

/** Sends this device's changes and takes in everyone else's, until nothing is waiting. */
export async function syncLedger(db: LedgerDb, send: Send): Promise<void> {
  let resets = 0;
  do {
    const { sent, request } = await db.transaction('r', allTables(db), async () => {
      const cursor = await db.cursor.get('cursor');
      const rows = await db.outbox.limit(MAX_CHANGES).toArray();
      const records = await pickRecords(db, rows);
      return {
        sent: rows,
        request: {
          ledger: cursor?.ledger ?? '',
          since: cursor?.rev ?? 0,
          changes: records.map((record, i) => ({
            ...record,
            at: rows[i]?.at ?? LONG_AGO,
            seen: rows[i]?.seen ?? 0,
          })),
        },
      };
    });
    const response = await send(request);
    if (response.reset) {
      resets += 1;
      if (resets > 1) throw new Error('The server keeps asking for the whole ledger.');
      await queueEverything(db);
    } else {
      await takeIn(db, sent, response);
    }
  } while ((await db.outbox.count()) > 0 || (await db.cursor.get('cursor'))?.ledger === '');
}

function takeIn(
  db: LedgerDb,
  sent: readonly OutboxRow[],
  response: Extract<SyncResponse, { reset: false }>,
): Promise<void> {
  return db.transaction('rw', allTables(db), async () => {
    const cursor = await db.cursor.get('cursor');
    // Another tab has already taken in a newer answer: this one would bring old records back.
    if (cursor && cursor.ledger === response.ledger && cursor.rev > response.rev) return;
    const stamps = new Set(sent.map((row) => row.stamp));
    const waiting = await db.outbox.toArray();
    const settled = waiting.filter((row) => stamps.has(row.stamp));
    await db.outbox.bulkDelete(settled.map((row) => [row.kind, row.id]));
    // A record with a change still to be sent keeps it for now; the server decides when it arrives,
    // and sends its own record back if that one wins.
    const edited = new Set(
      waiting.filter((row) => !stamps.has(row.stamp)).map((row) => `${row.kind}\n${row.id}`),
    );
    await writeRecords(
      db,
      response.records.filter((r) => !edited.has(`${r.kind}\n${r.id}`)),
    );
    await db.cursor.put({
      key: 'cursor',
      ledger: response.ledger,
      rev: response.rev,
      at: new Date().toISOString(),
    });
  });
}

/**
 * The server's database is new or went back to an older copy: whatever this device holds is offered
 * again, dated by its own last change, so nothing newer on the server is overwritten.
 */
function queueEverything(db: LedgerDb): Promise<void> {
  return db.transaction('rw', allTables(db), async () => {
    // Revisions of the old database mean nothing in the new one: from here only dates count.
    await db.outbox.toCollection().modify({ seen: 0 });
    const waiting = new Set((await db.outbox.toArray()).map((row) => `${row.kind}\n${row.id}`));
    const rows = (await readRecords(db))
      .filter((r) => !waiting.has(`${r.kind}\n${r.id}`))
      .map(({ kind, id, data }) => ({
        kind,
        id,
        at: (data as { updatedAt?: string }).updatedAt ?? LONG_AGO,
        seen: 0,
        stamp: crypto.randomUUID(),
      }));
    await db.outbox.bulkPut(rows);
    await db.cursor.put({ key: 'cursor', ledger: '', rev: 0, at: new Date().toISOString() });
  });
}
