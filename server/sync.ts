import type { RecordKind, SyncRequest, SyncResponse } from '../src/data/sync/protocol.ts';
import type { Db } from './db.ts';

interface Kept {
  kind: RecordKind;
  id: string;
  at: Date;
  rev: number;
}

const keyOf = (record: { kind: string; id: string }) => `${record.kind}\n${record.id}`;

/**
 * Takes a device's changes and answers with everything it has not seen. A change is kept when the
 * device had seen the record's latest state, or made the change later than that state; otherwise the
 * server's record goes back to the device. One sync at a time per person: the ledger row is locked.
 */
export function syncLedger(db: Db, userId: string, request: SyncRequest): Promise<SyncResponse> {
  return db.transaction(async (query) => {
    await query(`insert into ledgers (user_id) values ($1) on conflict do nothing`, [userId]);
    const [ledger] = await query<{ id: string; rev: number }>(
      `select id, rev from ledgers where user_id = $1 for update`,
      [userId],
    );
    if (!ledger) throw new Error('The ledger row is missing.');
    if (request.ledger === ledger.id && request.since > ledger.rev) {
      // The database went back to an older copy. Under a new id every device notices, also one that
      // comes after the revisions have caught up.
      await query(`update ledgers set id = gen_random_uuid() where user_id = $1`, [userId]);
      return { ledger: '', reset: true };
    }
    if (request.ledger && request.ledger !== ledger.id) return { ledger: ledger.id, reset: true };
    const since = request.ledger ? request.since : 0;

    const changes = [...new Map(request.changes.map((c) => [keyOf(c), c])).values()];
    const kept = new Map(
      (changes.length
        ? await query<Kept>(
            `select r.kind, r.id, r.at, r.rev from records r
             join unnest($2::text[], $3::text[]) as c (kind, id) on c.kind = r.kind and c.id = r.id
             where r.user_id = $1`,
            [userId, changes.map((c) => c.kind), changes.map((c) => c.id)],
          )
        : []
      ).map((record) => [keyOf(record), record]),
    );
    // A clock that runs ahead must not win every time.
    const now = Date.now();
    const dated = changes.map((c) => ({ ...c, time: Math.min(Date.parse(c.at), now) }));
    const wins = (change: (typeof dated)[number]) => {
      const current = kept.get(keyOf(change));
      return !current || current.rev <= change.seen || change.time > current.at.getTime();
    };
    const accepted = dated.filter(wins);
    const refused = dated.filter((change) => !wins(change));

    let { rev } = ledger;
    if (accepted.length) {
      rev += 1;
      await query(
        `insert into records (user_id, kind, id, data, at, rev)
         select $1, c.kind, c.id, c.data::json, c.at::timestamptz, $2
         from unnest($3::text[], $4::text[], $5::text[], $6::text[]) as c (kind, id, data, at)
         on conflict (user_id, kind, id)
         do update set data = excluded.data, at = excluded.at, rev = excluded.rev`,
        [
          userId,
          rev,
          accepted.map((c) => c.kind),
          accepted.map((c) => c.id),
          accepted.map((c) => (c.data === null ? null : JSON.stringify(c.data))),
          accepted.map((c) => new Date(c.time).toISOString()),
        ],
      );
      await query(`update ledgers set rev = $2 where user_id = $1`, [userId, rev]);
    }
    // What was just accepted is what the device already has (`rev` is new only for those). A refused
    // change always gets the server's record back, however long ago the device passed it.
    const records = await query<{ kind: RecordKind; id: string; data: unknown }>(
      `select kind, id, data from records
       where user_id = $1 and rev <= $3 and (rev > $2 or (kind, id) in
         (select * from unnest($4::text[], $5::text[])))
       order by rev, kind, id`,
      [userId, since, ledger.rev, refused.map((c) => c.kind), refused.map((c) => c.id)],
    );
    return { ledger: ledger.id, reset: false, rev, records };
  });
}
