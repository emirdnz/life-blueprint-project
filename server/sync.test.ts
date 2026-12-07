// @vitest-environment node
import 'fake-indexeddb/auto';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { LedgerDb } from '@/data/local/db';
import { createLocalRepository } from '@/data/local/localRepository';
import type { SyncRequest, SyncResponse } from '@/data/sync/protocol';
import { syncLedger } from '@/data/sync/sync';
import { demoLedger } from '@/domain/demo';
import { parseSnapshot } from '@/domain/schema';
import type { Transaction } from '@/domain/types';
import { createApp } from './app.ts';
import { fromPGlite, prepare } from './db.ts';

const PASSWORD = 'a-long-password';
let n = 0;

async function startServer() {
  const db = await prepare(fromPGlite(new PGlite('memory://')));
  const app = createApp(db, { origins: ['https://app.example'], setupCode: 'code-1' });
  const post = async (path: string, body: unknown, token?: string) => {
    const response = await app.request(`/api/${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: (await response.json()) as Record<string, string> };
  };
  return { db, app, post };
}
type Server = Awaited<ReturnType<typeof startServer>>;

/** A device with its own database, talking to the real server code. */
function device(token: string, server: () => Server) {
  const db = new LedgerDb(`device-${(n += 1)}`);
  const repo = createLocalRepository('account:ada', db);
  const requests: SyncRequest[] = [];
  const send = async (request: SyncRequest) => {
    requests.push(request);
    const { status, body } = await server().post('sync', request, token);
    if (status !== 200) throw new Error(`${status}: ${JSON.stringify(body)}`);
    return body as unknown as SyncResponse;
  };
  return { db, repo, requests, send, sync: () => syncLedger(db, send) };
}

const entry = (id: string, note: string, accountId = 'acc-cash'): Transaction => ({
  id,
  kind: 'expense',
  amount: 100,
  accountId,
  categoryId: 'cat-groceries',
  date: '2026-12-07',
  status: 'done',
  note,
  createdAt: '2026-12-07T10:00:00.000Z',
  updatedAt: '2026-12-07T10:00:00.000Z',
});
const pause = () => new Promise((resolve) => setTimeout(resolve, 5));

describe('two devices and the server', () => {
  let server: Server;
  let token: string;
  const add = () => device(token, () => server);
  type Device = ReturnType<typeof add>;
  const noteOf = async (d: Device, id: string) =>
    (await d.repo.load()).transactions.find((t) => t.id === id)?.note;
  const start = async () => {
    const laptop = add();
    const phone = add();
    await laptop.repo.replaceWith(demoLedger('2026-12-07', 'tr'));
    await laptop.sync();
    await phone.sync();
    return { laptop, phone };
  };

  beforeEach(async () => {
    server = await startServer();
    token = (await server.post('setup', { code: 'code-1', name: 'Ada', password: PASSWORD })).body
      .token!;
  });

  it('gives a new device the same ledger, with the envelopes in the same order', async () => {
    const { laptop, phone } = await start();
    const [a, b] = [await laptop.repo.load(), await phone.repo.load()];
    const byId = (x: { id: string }, y: { id: string }) => x.id.localeCompare(y.id);
    expect(b.accounts).toEqual(a.accounts);
    expect(b.categories).toEqual(a.categories);
    expect(b.transactions.sort(byId)).toEqual(a.transactions.sort(byId));
    expect(b.meta?.budgets).toEqual(a.meta?.budgets);
    expect(b.meta?.goals?.map((g) => g.id).sort()).toEqual(a.meta?.goals?.map((g) => g.id).sort());
    expect(b.meta?.currency).toBe(a.meta?.currency);
    expect(b.meta?.budgets?.length).toBeGreaterThan(2);
  });

  it('carries additions, edits and deletions both ways, and then has nothing to say', async () => {
    const { laptop, phone } = await start();
    await laptop.repo.putTransactions([entry('t1', 'bread')]);
    await laptop.sync();
    await phone.sync();
    expect(await noteOf(phone, 't1')).toBe('bread');
    await phone.repo.putTransactions([entry('t1', 'bread and milk')]);
    await phone.sync();
    await laptop.sync();
    expect(await noteOf(laptop, 't1')).toBe('bread and milk');
    await laptop.repo.removeTransaction('t1');
    await laptop.sync();
    await phone.sync();
    expect(await noteOf(phone, 't1')).toBeUndefined();

    phone.requests.length = 0;
    await phone.sync();
    expect(phone.requests).toHaveLength(1);
    expect(phone.requests[0]?.changes).toEqual([]);
  });

  it('keeps the later of two changes made apart, whoever comes online first', async () => {
    const { laptop, phone } = await start();
    for (const [id, first, second] of [
      ['early-first', laptop, phone],
      ['late-first', phone, laptop],
    ] as const) {
      await laptop.repo.putTransactions([entry(id, 'start')]);
      await laptop.sync();
      await phone.sync();
      await pause();
      await laptop.repo.putTransactions([entry(id, 'earlier')]);
      await pause();
      await phone.repo.putTransactions([entry(id, 'later')]);
      await first.sync();
      await second.sync();
      await first.sync();
      expect(await noteOf(laptop, id)).toBe('later');
      expect(await noteOf(phone, id)).toBe('later');
    }
  });

  it('keeps an envelope changed on one device and a goal changed on the other', async () => {
    const { laptop, phone } = await start();
    const { meta } = await laptop.repo.load();
    const budget = meta!.budgets![0]!;
    const goal = meta!.goals![0]!;
    await laptop.repo.updateMeta((m) => ({
      ...m!,
      budgets: m!.budgets!.map((b) => (b === m!.budgets![0] ? { ...b, amount: 77700 } : b)),
    }));
    await phone.repo.updateMeta((m) => ({
      ...m!,
      goals: m!.goals!.map((g) => (g.id === goal.id ? { ...g, name: 'Boat' } : g)),
    }));
    expect(await laptop.db.outbox.count()).toBe(1);
    await laptop.sync();
    await phone.sync();
    await laptop.sync();
    for (const d of [laptop, phone]) {
      const now = (await d.repo.load()).meta!;
      expect(now.budgets?.find((b) => b.categoryId === budget.categoryId)?.amount).toBe(77700);
      expect(now.goals?.find((g) => g.id === goal.id)?.name).toBe('Boat');
    }
    // Removing the first envelope is one change: those below it only move up.
    await laptop.repo.updateMeta((m) => ({ ...m!, budgets: m!.budgets!.slice(1) }));
    expect(await laptop.db.outbox.count()).toBe(1);
    await laptop.sync();
    await phone.sync();
    expect((await phone.repo.load()).meta?.budgets).toEqual(
      (await laptop.repo.load()).meta?.budgets,
    );
  });

  it('sends an edit made while the previous one is on its way', async () => {
    const { laptop, phone } = await start();
    await laptop.repo.putTransactions([entry('t1', 'first')]);
    let edited = false;
    await syncLedger(laptop.db, async (request) => {
      const answer = await laptop.send(request);
      if (!edited) await laptop.repo.putTransactions([entry('t1', 'second')]);
      edited = true;
      return answer;
    });
    expect(await laptop.db.outbox.count()).toBe(0);
    await phone.sync();
    expect(await noteOf(phone, 't1')).toBe('second');
  });

  it('keeps an edit made here while an older one from elsewhere is arriving', async () => {
    const { laptop, phone } = await start();
    await phone.repo.putTransactions([entry('t1', 'from the phone')]);
    await phone.sync();
    let edited = false;
    await syncLedger(laptop.db, async (request) => {
      const answer = await laptop.send(request);
      if (!edited) await laptop.repo.putTransactions([entry('t1', 'typed here meanwhile')]);
      edited = true;
      return answer;
    });
    await phone.sync();
    expect(await noteOf(laptop, 't1')).toBe('typed here meanwhile');
    expect(await noteOf(phone, 't1')).toBe('typed here meanwhile');
  });

  it('loses nothing when the answer never arrives', async () => {
    const { laptop, phone } = await start();
    await laptop.repo.putTransactions([entry('t1', 'bread')]);
    await expect(
      syncLedger(laptop.db, async (request) => {
        await laptop.send(request);
        throw new Error('connection lost');
      }),
    ).rejects.toThrow('connection lost');
    expect(await laptop.db.outbox.count()).toBe(1);
    await phone.sync();
    await phone.repo.putTransactions([entry('t1', 'bread, brown')]);
    await phone.sync();
    await laptop.sync();
    expect(await noteOf(laptop, 't1')).toBe('bread, brown');
  });

  it('ignores an old answer that arrives after a newer one (two tabs)', async () => {
    const { laptop, phone } = await start();
    await phone.repo.putTransactions([entry('t1', 'old')]);
    await phone.sync();
    let first = true;
    await syncLedger(laptop.db, async (request) => {
      const answer = await laptop.send(request);
      if (first) {
        first = false;
        await phone.repo.putTransactions([entry('t1', 'new')]);
        await phone.sync();
        await laptop.sync();
      }
      return answer;
    });
    expect(await noteOf(laptop, 't1')).toBe('new');
  });

  it('leaves out an entry whose account was deleted elsewhere, so a backup stays valid', async () => {
    const { laptop, phone } = await start();
    const removed = await laptop.repo.removeAccount('acc-cash');
    await phone.repo.putTransactions([entry('t1', 'bread')]);
    await laptop.sync();
    await phone.sync();
    await laptop.sync();
    expect(await noteOf(phone, 't1')).toBeUndefined();
    const backup = JSON.stringify(await phone.repo.exportSnapshot());
    expect(() => parseSnapshot(backup)).not.toThrow();
    await laptop.repo.putAccounts([removed!.account]);
    await laptop.sync();
    await phone.sync();
    expect(await noteOf(phone, 't1')).toBe('bread');
    expect(await noteOf(laptop, 't1')).toBe('bread');
  });

  it('keeps text a database may refuse: half an emoji, a null character, quotes', async () => {
    const { laptop, phone } = await start();
    const note = 'half \ud83d \u0000 "quote" \\ {a,b} ığüşöç';
    await laptop.repo.putTransactions([entry('t1', note)]);
    await laptop.sync();
    await phone.sync();
    expect(await noteOf(phone, 't1')).toBe(note);
  });

  it('fills a new, empty server from the devices', async () => {
    const { laptop, phone } = await start();
    const before = (await laptop.repo.load()).transactions.length;
    server = await startServer();
    token = (await server.post('setup', { code: 'code-1', name: 'ada', password: PASSWORD })).body
      .token!;
    const again = (d: Device) =>
      syncLedger(
        d.db,
        async (request) =>
          (await server.post('sync', request, token)).body as unknown as SyncResponse,
      );
    await phone.repo.putTransactions([entry('t1', 'only on the phone')]);
    await again(laptop);
    await again(phone);
    await again(laptop);
    expect(await noteOf(laptop, 't1')).toBe('only on the phone');
    const third = add();
    await third.sync();
    expect((await third.repo.load()).transactions).toHaveLength(before + 1);
  });

  it('notices a database that went back to an older copy, also on the device that comes late', async () => {
    const { laptop, phone } = await start();
    for (const note of ['1', '2', '3']) {
      await laptop.repo.putTransactions([entry('t1', note)]);
      await laptop.sync();
    }
    await phone.sync();
    await server.db.query(`delete from records where rev > 1`);
    await server.db.query(`update ledgers set rev = 1`);
    for (const note of ['4', '5', '6', '7']) {
      await laptop.repo.putTransactions([entry(`after-${note}`, note)]);
      await laptop.sync();
    }
    await phone.sync();
    expect(await noteOf(phone, 't1')).toBe('3');
    for (const note of ['4', '5', '6', '7'])
      expect(await noteOf(phone, `after-${note}`)).toBe(note);
  });

  it('does not let a long queue of old records win over a newer one', async () => {
    const { laptop, phone } = await start();
    const many = Array.from({ length: 2500 }, (_, i) => entry(`z-${i}`, 'old'));
    await laptop.repo.putTransactions(many);
    await laptop.sync();
    await phone.sync();
    await pause();
    // The phone, offline, touches everything; later the laptop changes the last record sent.
    await phone.repo.putTransactions(many);
    await pause();
    await laptop.repo.putTransactions([entry('z-999', 'newer')]);
    await laptop.sync();
    await phone.sync();
    await laptop.sync();
    expect(await noteOf(phone, 'z-999')).toBe('newer');
    expect(await noteOf(laptop, 'z-999')).toBe('newer');
  });

  it('sends a very large ledger in parts', async () => {
    const { laptop, phone } = await start();
    await laptop.repo.putTransactions(
      Array.from({ length: 4500 }, (_, i) => entry(`big-${i}`, `entry ${i}`)),
    );
    laptop.requests.length = 0;
    await laptop.sync();
    expect(laptop.requests).toHaveLength(3);
    await phone.sync();
    expect(await noteOf(phone, 'big-4499')).toBe('entry 4499');
  });

  it('does not let a clock that runs ahead win for ever', async () => {
    const { laptop, phone } = await start();
    await laptop.repo.putTransactions([entry('t1', 'from the future')]);
    await laptop.db.outbox.toCollection().modify({ at: '2099-01-01T00:00:00.000Z' });
    await laptop.sync();
    await pause();
    await phone.repo.putTransactions([entry('t1', 'now')]);
    await phone.sync();
    expect(await noteOf(phone, 't1')).toBe('now');
  });
});

describe('the door', () => {
  it('opens one account with the setup code, once', async () => {
    const { post, db } = await startServer();
    const setup = (code: string, name: string, password = PASSWORD) =>
      post('setup', { code, name, password });
    expect((await setup('nope', 'ada')).status).toBe(403);
    expect((await setup('code-1', 'ada', 'abc')).status).toBe(400);
    expect((await setup('code-1', 'demo')).status).toBe(400);
    expect((await setup('code-1', 'İREM')).body.name).toBe('irem');
    expect((await setup('code-1', 'irem', 'another-password')).body.error).toBe('code');
    expect((await setup('code-1', 'other')).body.error).toBe('name');
    expect(JSON.stringify(await db.query('select * from users'))).not.toContain(PASSWORD);
  });

  it('takes a password of four characters', async () => {
    const { post } = await startServer();
    const setup = { code: 'code-1', name: 'ada', password: '12ab' };
    expect((await post('setup', setup)).status).toBe(200);
    expect((await post('sign-in', { name: 'ada', password: '12ab' })).status).toBe(200);
  });

  it('is closed without a setup code', async () => {
    const app = createApp((await startServer()).db, { origins: [] });
    const response = await app.request('/api/setup', {
      method: 'POST',
      body: JSON.stringify({ code: 'undefined', name: 'ada', password: PASSWORD }),
    });
    expect(response.status).toBe(403);
  });

  it('gives a forgotten password a new one with a new code, and ends the old sessions', async () => {
    const { post, db } = await startServer();
    const old = (await post('setup', { code: 'code-1', name: 'ada', password: PASSWORD })).body;
    const renewed = createApp(db, { origins: [], setupCode: 'code-2' });
    const response = await renewed.request('/api/setup', {
      method: 'POST',
      body: JSON.stringify({ code: 'code-2', name: 'Ada', password: 'brand-new-password' }),
    });
    expect(response.status).toBe(200);
    const sync = { ledger: '', since: 0, changes: [] };
    expect((await post('sync', sync, old.token)).status).toBe(401);
    expect((await post('sign-in', { name: 'ada', password: PASSWORD })).status).toBe(401);
    expect((await post('sign-in', { name: 'ada', password: 'brand-new-password' })).status).toBe(
      200,
    );
  });

  it('signs in and out, changes the password and signs the other devices out', async () => {
    const { post } = await startServer();
    await post('setup', { code: 'code-1', name: 'ada', password: PASSWORD });
    const signIn = (password: string, name = 'ADA') => post('sign-in', { name, password });
    const sync = (token?: string) => post('sync', { ledger: '', since: 0, changes: [] }, token);
    const laptop = (await signIn(PASSWORD)).body.token!;
    const phone = (await signIn(PASSWORD)).body.token!;
    expect((await signIn('wrong-password')).status).toBe(401);
    expect((await signIn(PASSWORD, 'nobody')).status).toBe(401);
    expect((await sync()).status).toBe(401);
    expect((await sync('made-up')).status).toBe(401);
    expect((await sync(phone)).status).toBe(200);
    const change = { current: 'wrong-password', next: 'a-new-password' };
    expect((await post('password', change, laptop)).status).toBe(403);
    expect((await post('password', { ...change, current: PASSWORD }, laptop)).status).toBe(200);
    expect((await sync(phone)).status).toBe(401);
    expect((await sync(laptop)).status).toBe(200);
    await post('sign-out', {}, laptop);
    expect((await sync(laptop)).status).toBe(401);
  });

  it('stops guessing after 10 tries, also when they come at once', async () => {
    const { post } = await startServer();
    await post('setup', { code: 'code-1', name: 'ada', password: PASSWORD });
    const tries = await Promise.all(
      Array.from({ length: 15 }, (_, i) =>
        post('sign-in', { name: 'ada', password: `guess-${i}` }),
      ),
    );
    expect(tries.filter((t) => t.status === 401)).toHaveLength(10);
    expect(tries.filter((t) => t.status === 429)).toHaveLength(5);
  });

  it('does not lock the owner out when someone else is guessing', async () => {
    const { app, post } = await startServer();
    await post('setup', { code: 'code-1', name: 'ada', password: PASSWORD });
    const from = async (address: string, password: string) =>
      (
        await app.request('/api/sign-in', {
          method: 'POST',
          headers: { 'CF-Connecting-IP': address },
          body: JSON.stringify({ name: 'ada', password }),
        })
      ).status;
    await Promise.all(Array.from({ length: 10 }, () => from('2001:db8:1:2::1', 'guess')));
    expect(await from('2001:db8:1:2:ffff::9', PASSWORD)).toBe(429);
    expect(await from('203.0.113.7', PASSWORD)).toBe(200);
  });

  it('answers only our own site in a browser, and refuses nonsense', async () => {
    const { app, post } = await startServer();
    const from = async (origin: string) =>
      (await app.request('/api/health', { headers: { Origin: origin } })).headers.get(
        'Access-Control-Allow-Origin',
      );
    expect(await from('https://app.example')).toBe('https://app.example');
    expect(await from('https://evil.example')).toBeNull();
    const { token } = (await post('setup', { code: 'code-1', name: 'ada', password: PASSWORD }))
      .body;
    const bad = { kind: 'nonsense', id: 'x', data: {}, at: new Date().toISOString(), seen: 0 };
    expect((await post('sync', { ledger: '', since: 0, changes: [bad] }, token)).status).toBe(400);
    expect((await post('sync', 'text', token)).status).toBe(400);
  });
});
