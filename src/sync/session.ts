/** The server sign-in, and the only way to reach a server. Shared by backup, sharing and the API. */
import * as SecureStore from 'expo-secure-store';
import * as repo from '../db/repo';
import { assertCloudAllowed } from '../privacy';
import { SyncError, type Backend, type BackendKind, type Fetch, type Session } from './backend';
import { pocketbase } from './pocketbase';

const SESSION = 'sync_session';

/** Every request goes through here, so Fully local can't be skipped by accident. */
export const f: Fetch = (...a) => {
  assertCloudAllowed();
  return fetch(...a);
};

const BACKENDS: Record<BackendKind, Backend> = { pocketbase };

/** The code that talks to a kind of server. Sign-ins and share codes from before 0.24 don't name one: PocketBase. */
export function backendFor(kind: BackendKind = 'pocketbase'): Backend {
  return BACKENDS[kind];
}

export async function getJson<T>(key: string): Promise<T | null> {
  const raw = await SecureStore.getItemAsync(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

export async function getSession(): Promise<Session | null> {
  return getJson<Session>(SESSION);
}

export async function setSession(s: Session | null) {
  checked = null;
  repo.deleteKv('sync_expired');
  if (s) await SecureStore.setItemAsync(SESSION, JSON.stringify(s));
  else await SecureStore.deleteItemAsync(SESSION);
}

const EXPIRED = 'sync_expired';

/** True when the server no longer accepts this sign-in, so the person has to sign in again. */
export function sessionExpired(): boolean {
  return repo.getKv(EXPIRED) != null;
}

let checked: { token: string; at: number } | null = null;

/**
 * The session, checked and extended with the server (at most once an hour). A server can
 * answer "nothing here" instead of "signed out" to an expired sign-in, so without this a
 * delete could look done when it wasn't. Null when not signed in; throws when it isn't valid.
 */
export async function freshSession(): Promise<Session | null> {
  const s = await getSession();
  if (!s || (checked?.token === s.token && Date.now() - checked.at < 3600_000)) return s;
  try {
    const next = await backendFor(s.backend).refresh(f, s);
    await setSession(next);
    checked = { token: next.token, at: Date.now() };
    return next;
  } catch (e) {
    if (e instanceof SyncError && (e.status === 401 || e.status === 403)) repo.setKv(EXPIRED, '1', false);
    throw e;
  }
}

export async function withSession<T>(fn: (s: Session) => Promise<T>): Promise<T | null> {
  const s = await freshSession();
  return s ? fn(s) : null;
}
