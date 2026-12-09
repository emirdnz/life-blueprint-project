import type { Budget, Goal, LedgerMeta, Note, SalaryProfile, WorkDay } from '@/domain/types';
import type { LedgerDb } from '../local/db';
import type { RecordKind, SyncRecord } from './protocol';

/**
 * On the device the currency, envelopes and goals share one row. On the server each is a record of its
 * own, so an envelope changed on the phone and a goal changed on the laptop both stay.
 */
export function metaRecords(meta: LedgerMeta | undefined): SyncRecord[] {
  if (!meta) return [];
  const { budgets = [], goals = [], workDays = [], notes = [], salary, currency, createdAt } = meta;
  return [
    { kind: 'ledger', id: 'ledger', data: { currency, createdAt } },
    ...budgets.map((b, order): SyncRecord => ({
      kind: 'budget',
      id: b.categoryId,
      data: { ...b, order },
    })),
    ...goals.map((g): SyncRecord => ({ kind: 'goal', id: g.id, data: g })),
    ...(salary ? [{ kind: 'salary', id: 'salary', data: salary } satisfies SyncRecord] : []),
    ...workDays.map((d): SyncRecord => ({ kind: 'workday', id: d.date, data: d })),
    ...notes.map((n): SyncRecord => ({ kind: 'note', id: n.id, data: n })),
  ];
}

const keyOf = ({ kind, id }: SyncRecord) => `${kind}\n${id}`;
/** An envelope that only slides up because one above it was removed has not changed. */
const contentOf = ({ data }: SyncRecord) =>
  JSON.stringify(data, (key, value: unknown) => (key === 'order' ? undefined : value));

export function changedMetaRecords(
  before: LedgerMeta | undefined,
  after: LedgerMeta | undefined,
): Array<Pick<SyncRecord, 'kind' | 'id'>> {
  const old = new Map(metaRecords(before).map((r) => [keyOf(r), r]));
  const changed = metaRecords(after).filter((record) => {
    const previous = old.get(keyOf(record));
    old.delete(keyOf(record));
    return !previous || contentOf(previous) !== contentOf(record);
  });
  return [...changed, ...old.values()];
}

type PlacedBudget = Budget & { order?: number };

function applyToMeta(
  meta: LedgerMeta | undefined,
  records: readonly SyncRecord[],
): LedgerMeta | undefined {
  let core: LedgerMeta | undefined = meta;
  let budgets = [...(meta?.budgets ?? [])];
  let goals = [...(meta?.goals ?? [])];
  let salary = meta?.salary;
  let workDays = [...(meta?.workDays ?? [])];
  let notes = [...(meta?.notes ?? [])];
  const placeOf = (r: SyncRecord) => (r.data as PlacedBudget | null)?.order ?? 0;
  for (const { kind, id, data } of [...records].sort((a, b) => placeOf(a) - placeOf(b))) {
    if (kind === 'ledger') {
      core = data ? { ...core, ...(data as LedgerMeta) } : undefined;
    } else if (kind === 'budget') {
      const at = budgets.findIndex((b) => b.categoryId === id);
      if (!data) budgets = budgets.filter((b) => b.categoryId !== id);
      else {
        const { order = budgets.length, ...budget } = data as PlacedBudget;
        if (at >= 0) budgets[at] = budget;
        else budgets.splice(order, 0, budget);
      }
    } else if (kind === 'goal') {
      goals = goals.filter((g) => g.id !== id);
      if (data) goals.push(data as Goal);
    } else if (kind === 'salary') {
      salary = (data as SalaryProfile | null) ?? undefined;
    } else if (kind === 'workday') {
      workDays = workDays.filter((d) => d.date !== id);
      if (data) workDays.push(data as WorkDay);
    } else if (kind === 'note') {
      notes = notes.filter((n) => n.id !== id);
      if (data) notes.push(data as Note);
    }
  }
  goals.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  workDays.sort((a, b) => a.date.localeCompare(b.date));
  notes.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return core && { ...core, budgets, goals, salary, workDays, notes };
}

const TABLES = {
  account: 'accounts',
  category: 'categories',
  transaction: 'transactions',
} as const;
type TableKind = keyof typeof TABLES;
const isTableKind = (kind: RecordKind): kind is TableKind => kind in TABLES;
const tableOf = (db: LedgerDb, kind: TableKind) => db.table<{ id: string }, string>(TABLES[kind]);

/** Writes records from the server into the device's ledger. Runs inside the caller's transaction. */
export async function writeRecords(db: LedgerDb, records: readonly SyncRecord[]): Promise<void> {
  for (const kind of Object.keys(TABLES) as TableKind[]) {
    const own = records.filter((r) => r.kind === kind);
    if (!own.length) continue;
    await tableOf(db, kind).bulkPut(own.flatMap((r) => (r.data ? [r.data as { id: string }] : [])));
    await tableOf(db, kind).bulkDelete(own.filter((r) => !r.data).map((r) => r.id));
  }
  const meta = records.filter((r) => !isTableKind(r.kind));
  if (!meta.length) return;
  const before = (await db.meta.get('ledger'))?.value;
  const value = applyToMeta(before, meta);
  if (value) await db.meta.put({ key: 'ledger', value });
}

/** Every record of the device's ledger. Runs inside the caller's transaction. */
export async function readRecords(db: LedgerDb): Promise<SyncRecord[]> {
  const records = metaRecords((await db.meta.get('ledger'))?.value);
  for (const kind of Object.keys(TABLES) as TableKind[]) {
    for (const data of await tableOf(db, kind).toArray()) records.push({ kind, id: data.id, data });
  }
  return records;
}

/** The current state of some records; one that is gone comes back with `data: null`. */
export async function pickRecords(
  db: LedgerDb,
  keys: ReadonlyArray<Pick<SyncRecord, 'kind' | 'id'>>,
): Promise<SyncRecord[]> {
  const meta = new Map(
    metaRecords((await db.meta.get('ledger'))?.value).map((r) => [keyOf(r), r.data]),
  );
  const picked: SyncRecord[] = [];
  for (const { kind, id } of keys) {
    const data = isTableKind(kind)
      ? await tableOf(db, kind).get(id)
      : meta.get(keyOf({ kind, id, data: null }));
    picked.push({ kind, id, data: data ?? null });
  }
  return picked;
}
