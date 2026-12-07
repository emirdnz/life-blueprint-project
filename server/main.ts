import { serve } from '@hono/node-server';
import pg from 'pg';
import { createApp } from './app.ts';
import { fromPool, prepare } from './db.ts';

/** The published server. Its settings come from the environment; nothing secret has a default. */
const required = (key: string): string => {
  const value = process.env[key]?.trim();
  if (!value) throw new Error(`${key} is not set.`);
  return value;
};

const pool = new pg.Pool({ connectionString: required('DATABASE_URL'), max: 5 });
// The database closes idle connections when it goes to sleep; the pool opens new ones.
pool.on('error', (error) => console.warn('An idle database connection was closed.', error.message));

const app = createApp(await prepare(fromPool(pool)), {
  origins: required('APP_ORIGIN')
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, '')),
  setupCode: process.env.SETUP_CODE?.trim() || undefined,
});
const port = Number(process.env.PORT ?? 5182);
const server = serve({ fetch: app.fetch, port, hostname: '0.0.0.0' }, () =>
  console.log(`Life Blueprint server is listening on port ${port}.`),
);

process.on('SIGTERM', () => {
  server.close(() => void pool.end());
});
