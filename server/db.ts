import type { PGlite } from '@electric-sql/pglite';
import type { Pool } from 'pg';

type Row = Record<string, unknown>;
export type Query = <T = Row>(sql: string, params?: unknown[]) => Promise<T[]>;

/** The little that the server needs from a database: Postgres when published, PGlite on a desk. */
export interface Db {
  query: Query;
  transaction<T>(work: (query: Query) => Promise<T>): Promise<T>;
}

/**
 * Tables are only ever added here, never dropped. `records.data` is `json`, not `jsonb`: it keeps the
 * text as sent, so half an emoji in a note cannot make the database refuse a record.
 */
const SCHEMA = [
  `create table if not exists users (
    id uuid primary key default gen_random_uuid(),
    name text not null unique,
    password text not null,
    created_at timestamptz not null default now()
  )`,
  `create table if not exists sessions (
    token_hash text primary key,
    user_id uuid not null references users (id),
    created_at timestamptz not null default now(),
    seen_at timestamptz not null default now()
  )`,
  `create table if not exists used_codes (
    code_hash text primary key,
    used_at timestamptz not null default now()
  )`,
  `create table if not exists ledgers (
    user_id uuid primary key references users (id),
    id uuid not null default gen_random_uuid(),
    rev integer not null default 0
  )`,
  `create table if not exists records (
    user_id uuid not null references users (id),
    kind text not null,
    id text not null,
    data json,
    at timestamptz not null,
    rev integer not null,
    primary key (user_id, kind, id)
  )`,
  `create index if not exists records_by_rev on records (user_id, rev)`,
];

export async function prepare(db: Db): Promise<Db> {
  for (const statement of SCHEMA) await db.query(statement);
  return db;
}

export const fromPool = (pool: Pool): Db => ({
  query: async <T>(sql: string, params?: unknown[]) => (await pool.query(sql, params)).rows as T[],
  async transaction(work) {
    const client = await pool.connect();
    let broken: Error | undefined;
    // The pool only listens to idle connections; one lost in the middle of work would end the process.
    const lost = (error: Error) => {
      broken = error;
    };
    client.on('error', lost);
    try {
      await client.query('begin');
      const result = await work(
        async <T>(sql: string, params?: unknown[]) => (await client.query(sql, params)).rows as T[],
      );
      await client.query('commit');
      return result;
    } catch (error) {
      await client.query('rollback').catch(lost);
      throw error;
    } finally {
      client.off('error', lost);
      // A connection that was lost or cannot roll back is closed instead of being used again.
      client.release(broken);
    }
  },
});

export const fromPGlite = (lite: PGlite): Db => ({
  query: async <T>(sql: string, params?: unknown[]) => (await lite.query<T>(sql, params)).rows,
  transaction: (work) =>
    lite.transaction((tx) =>
      work(async <T>(sql: string, params?: unknown[]) => (await tx.query<T>(sql, params)).rows),
    ),
});
