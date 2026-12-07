import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { compress } from 'hono/compress';
import { cors } from 'hono/cors';
import { z } from 'zod';
import { MAX_CHANGES, RECORD_KINDS, type SyncRequest } from '../src/data/sync/protocol.ts';
import { cleanName, MIN_PASSWORD } from '../src/domain/username.ts';
import type { Db, Query } from './db.ts';
import { createLimiter } from './limiter.ts';
import { digest, hashPassword, newToken, passwordMatches, sameSecret } from './secrets.ts';
import { syncLedger } from './sync.ts';

export interface Options {
  /** Addresses the app is opened from; a browser refuses to hand our answers to any other site. */
  origins: string[];
  /** Opens the first account, or sets a forgotten password. Every code works once. */
  setupCode?: string;
}

/** A device that has not synced for this long signs in again. */
const SESSION_DAYS = 90;

const name = z
  .string()
  .max(60)
  .transform(cleanName)
  .refine((n) => n !== '' && n !== 'demo');
const newPassword = z.string().min(MIN_PASSWORD).max(200);
const typedPassword = z.string().max(200);

const setupBody = z.object({ code: z.string().min(1).max(200), name, password: newPassword });
const signInBody = z.object({ name, password: typedPassword });
const passwordBody = z.object({ current: typedPassword, next: newPassword });
const syncBody = z.object({
  ledger: z.union([z.literal(''), z.uuid()]),
  since: z.number().int().min(0).max(2_147_483_647),
  changes: z
    .array(
      z.object({
        kind: z.enum(RECORD_KINDS),
        id: z.string().min(1).max(200),
        data: z.record(z.string(), z.unknown()).nullable(),
        at: z.iso.datetime(),
        seen: z.number().int().min(0),
      }),
    )
    .max(MAX_CHANGES),
});

interface User {
  id: string;
  name: string;
  password: string;
}

const read = async <T>(c: Context, schema: z.ZodType<T>): Promise<T | undefined> => {
  const body: unknown = await c.req.json().catch(() => undefined);
  return schema.safeParse(body).data;
};

/**
 * Where a request comes from. Render's edge (Cloudflare) writes this header itself, so a visitor cannot
 * make it up. An IPv6 home has countless addresses; its first half is one visitor.
 */
const visitorOf = (c: Context): string => {
  const address = c.req.header('CF-Connecting-IP') ?? 'local';
  return address.includes(':') ? address.split(':').slice(0, 4).join(':') : address;
};

async function openSession(query: Query, userId: string): Promise<string> {
  const token = newToken();
  await query(`insert into sessions (token_hash, user_id) values ($1, $2)`, [
    digest(token),
    userId,
  ]);
  return token;
}

export function createApp(db: Db, { origins, setupCode }: Options) {
  const attempts = createLimiter(10, 60, 60 * 60_000);

  const signedIn = async (c: Context): Promise<(User & { session: string }) | undefined> => {
    const token = /^Bearer (\S+)$/.exec(c.req.header('Authorization') ?? '')?.[1];
    if (!token) return undefined;
    const session = digest(token);
    const [user] = await db.query<User & { stale: boolean }>(
      `select u.id, u.name, u.password, s.seen_at < now() - interval '1 day' as stale
       from sessions s join users u on u.id = s.user_id
       where s.token_hash = $1 and s.seen_at > now() - make_interval(days => $2)`,
      [session, SESSION_DAYS],
    );
    if (user?.stale) {
      await db.query(`update sessions set seen_at = now() where token_hash = $1`, [session]);
    }
    return user && { ...user, session };
  };

  const app = new Hono();
  app.use(compress());
  app.use(
    '/api/*',
    cors({
      origin: origins,
      allowMethods: ['GET', 'POST'],
      allowHeaders: ['Authorization', 'Content-Type'],
      // The browser asks permission once a day, not before every sync.
      maxAge: 86_400,
    }),
    bodyLimit({ maxSize: 8 * 1024 * 1024, onError: (c) => c.json({ error: 'too-big' }, 413) }),
    async (c, next) => {
      await next();
      c.header('Cache-Control', 'no-store');
    },
  );
  app.onError((error, c) => {
    console.error(`${c.req.method} ${c.req.path} failed.`, error);
    return c.json({ error: 'failed' }, 500);
  });

  app.get('/api/health', (c) => c.json({ ok: true }));

  app.post('/api/setup', async (c) => {
    const body = await read(c, setupBody);
    if (!body) return c.json({ error: 'invalid' }, 400);
    if (!attempts.allow(visitorOf(c))) return c.json({ error: 'wait' }, 429);
    if (!setupCode || !sameSecret(body.code, setupCode)) return c.json({ error: 'code' }, 403);
    const password = await hashPassword(body.password);
    const token = await db.transaction(async (query) => {
      const users = await query<User>(`select id, name from users`);
      const existing = users.find((u) => u.name === body.name);
      // With an account in place a new code only renews its password; it does not add people.
      if (users.length && !existing) return 'name' as const;
      const fresh = await query(
        `insert into used_codes (code_hash) values ($1) on conflict do nothing returning code_hash`,
        [digest(setupCode)],
      );
      if (!fresh.length) return undefined;
      if (existing) {
        await query(`update users set password = $2 where id = $1`, [existing.id, password]);
        await query(`delete from sessions where user_id = $1`, [existing.id]);
        return { token: await openSession(query, existing.id) };
      }
      const [user] = await query<User>(
        `insert into users (name, password) values ($1, $2) returning id`,
        [body.name, password],
      );
      if (!user) throw new Error('The account was not created.');
      return { token: await openSession(query, user.id) };
    });
    if (token === 'name') return c.json({ error: 'name' }, 403);
    if (!token) return c.json({ error: 'code' }, 403);
    attempts.clear(visitorOf(c));
    return c.json({ name: body.name, ...token });
  });

  app.post('/api/sign-in', async (c) => {
    const body = await read(c, signInBody);
    if (!body) return c.json({ error: 'wrong' }, 401);
    if (!attempts.allow(visitorOf(c))) return c.json({ error: 'wait' }, 429);
    const [user] = await db.query<User>(`select id, name, password from users where name = $1`, [
      body.name,
    ]);
    if (!(await passwordMatches(body.password, user?.password)) || !user) {
      return c.json({ error: 'wrong' }, 401);
    }
    attempts.clear(visitorOf(c));
    return c.json({ name: user.name, token: await openSession(db.query, user.id) });
  });

  app.post('/api/sign-out', async (c) => {
    const user = await signedIn(c);
    if (user) await db.query(`delete from sessions where token_hash = $1`, [user.session]);
    return c.json({ ok: true });
  });

  /** Every other device signs in again with the new password. */
  app.post('/api/password', async (c) => {
    const user = await signedIn(c);
    if (!user) return c.json({ error: 'signed-out' }, 401);
    const body = await read(c, passwordBody);
    if (!body) return c.json({ error: 'invalid' }, 400);
    if (!attempts.allow(visitorOf(c))) return c.json({ error: 'wait' }, 429);
    if (!(await passwordMatches(body.current, user.password))) {
      return c.json({ error: 'wrong' }, 403);
    }
    attempts.clear(visitorOf(c));
    const password = await hashPassword(body.next);
    await db.transaction(async (query) => {
      await query(`update users set password = $2 where id = $1`, [user.id, password]);
      await query(`delete from sessions where user_id = $1 and token_hash <> $2`, [
        user.id,
        user.session,
      ]);
    });
    return c.json({ ok: true });
  });

  app.post('/api/sync', async (c) => {
    const user = await signedIn(c);
    if (!user) return c.json({ error: 'signed-out' }, 401);
    const body = await read(c, syncBody);
    if (!body) return c.json({ error: 'invalid' }, 400);
    return c.json(await syncLedger(db, user.id, body satisfies SyncRequest));
  });

  return app;
}
