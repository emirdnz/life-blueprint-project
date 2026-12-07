import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { serve } from '@hono/node-server';
import { createApp } from './app.ts';
import { fromPGlite, prepare } from './db.ts';
import { newToken } from './secrets.ts';

/**
 * The same server on your own machine, with a Postgres that lives in `server/.data` (PGlite), so there
 * is nothing to install. `FD_DATA=memory` starts empty every time; the browser tests use that.
 */
const folder = fileURLToPath(new URL('.data', import.meta.url));
const memory = process.env.FD_DATA === 'memory';
if (!memory) mkdirSync(folder, { recursive: true });

const db = await prepare(fromPGlite(new PGlite(memory ? 'memory://' : folder)));
const setupCode = process.env.SETUP_CODE ?? newToken();
const app = createApp(db, {
  origins: ['http://localhost:5180', 'http://localhost:5181'],
  setupCode,
});
serve({ fetch: app.fetch, port: 5182, hostname: 'localhost' }, () => {
  console.log('Life Blueprint server: http://localhost:5182');
  console.log(
    `First account or forgotten password: http://localhost:5180/#kur=${encodeURIComponent(setupCode)}`,
  );
});
