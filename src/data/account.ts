import { cleanName } from '@/domain/username';
import type { LedgerId } from './repository';
import type { SyncRequest, SyncResponse } from './sync/protocol';

/** Empty: the server answers under the app's own address (`/api`), as `npm run dev` arranges. */
const SERVER = import.meta.env.VITE_API_URL?.replace(/\/$/, '') ?? '';
const KEY = 'fd.account';
/** A sleeping server needs about a minute to wake up. */
const PATIENCE = 90_000;

/** The account signed in on this device. The token stands in for the password, which is not kept. */
export interface Account {
  name: string;
  token: string;
}

export const ledgerOf = (account: Account): LedgerId => `account:${account.name}`;

export function readAccount(): Account | undefined {
  try {
    const stored = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? 'null') as Account | null;
    if (typeof stored?.name === 'string' && typeof stored.token === 'string') return stored;
  } catch (error) {
    console.warn('The account of this device could not be read.', error);
  }
  return undefined;
}

const keep = (account: Account): Account => {
  localStorage.setItem(KEY, JSON.stringify(account));
  return account;
};

export const forgetAccount = () => localStorage.removeItem(KEY);

/** `offline`: no connection, or the server did not answer. The others are the server's own words. */
export type Refusal =
  'offline' | 'failed' | 'wrong' | 'wait' | 'code' | 'name' | 'invalid' | 'signed-out';

export class ServerError extends Error {
  readonly refusal: Refusal;
  constructor(refusal: Refusal, cause?: unknown) {
    super(`The server said: ${refusal}`, { cause });
    this.refusal = refusal;
  }
}

async function call<T>(path: string, body: unknown, token?: string): Promise<T> {
  const text = JSON.stringify(body);
  let response: Response;
  try {
    response = await fetch(`${SERVER}/api/${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: text,
      // An entry saved just before the app is closed still goes out (browsers allow 64 KB for this).
      keepalive: text.length < 15_000,
      signal: AbortSignal.timeout(PATIENCE),
    });
  } catch (error) {
    throw new ServerError('offline', error);
  }
  const answer = (await response.json().catch(() => undefined)) as
    (T & { error?: Refusal }) | undefined;
  if (response.ok && answer) return answer;
  // An error page instead of our own answer: the host is still starting the server.
  throw new ServerError(answer?.error ?? 'offline');
}

export const signInWith = async (username: string, password: string): Promise<Account> =>
  keep(await call<Account>('sign-in', { name: cleanName(username), password }));

/** The setup link opens the first account, or gives an existing one a new password. */
export const setUpAccount = async (
  code: string,
  username: string,
  password: string,
): Promise<Account> =>
  keep(await call<Account>('setup', { code, name: cleanName(username), password }));

export const changePassword = (current: string, next: string): Promise<unknown> =>
  call('password', { current, next }, readAccount()?.token);

export const endSession = (account: Account): Promise<unknown> =>
  call('sign-out', {}, account.token);

export const sendSync = (account: Account, request: SyncRequest): Promise<SyncResponse> =>
  call<SyncResponse>('sync', request, account.token);
