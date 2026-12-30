/**
 * A tiny client for PocketBase: the Sabr server, or one you run yourself. Only used when
 * you turn sync on. Vaults are already encrypted on the phone (see crypto.ts); only what you
 * pick for the API is stored readable.
 *
 * Server setup: server/README.md. One collection, "vaults":
 *   owner (relation to users), kind ("backup" | "share"), data (encrypted text).
 */
import type { ApiScope, PublishedDoc } from '../domain/publish';
import { normalizeServer, SyncError, type ApiKeyInfo, type Backend, type Fetch, type Session, type Vault } from './backend';

async function call<T>(f: Fetch, url: string, init: RequestInit & { token?: string } = {}): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (init.token) headers.Authorization = init.token;
  let res: Response;
  try {
    res = await f(url, { ...init, headers });
  } catch (e) {
    // Fully local refused before anything was sent; say that rather than "can't reach".
    if (e instanceof Error && e.name === 'FullyLocalError') throw e;
    throw new SyncError('Could not reach the server. Check the address and your connection.');
  }
  const text = await res.text();
  let body: { message?: string } = {};
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    if (res.ok) throw new SyncError('The server sent something unexpected. Check the address points to your PocketBase server.', res.status);
  }
  if (!res.ok) {
    const msg =
      res.status === 401 || res.status === 403
        ? 'Signed out. Sign in to your server again.'
        : res.status === 404
          ? 'Not found on the server.'
          : body?.message || `Server error (${res.status})`;
    throw new SyncError(msg, res.status);
  }
  return body as T;
}

async function signIn(f: Fetch, server: string, email: string, password: string): Promise<Session> {
  const s = normalizeServer(server);
  const r = await call<{ token: string; record: { id: string; email: string } }>(f, `${s}/api/collections/users/auth-with-password`, {
    method: 'POST',
    body: JSON.stringify({ identity: email.trim(), password }),
  });
  return { backend: 'pocketbase', server: s, token: r.token, userId: r.record.id, email: r.record.email ?? email.trim() };
}

async function signUp(f: Fetch, server: string, email: string, password: string): Promise<Session> {
  const s = normalizeServer(server);
  await call(f, `${s}/api/collections/users/records`, {
    method: 'POST',
    body: JSON.stringify({ email: email.trim(), password, passwordConfirm: password }),
  });
  return signIn(f, s, email, password);
}

/** Extends the session; tokens otherwise expire after the server's set time. */
async function refresh(f: Fetch, session: Session): Promise<Session> {
  const r = await call<{ token: string }>(f, `${session.server}/api/collections/users/auth-refresh`, { method: 'POST', token: session.token });
  return { ...session, token: r.token };
}

/** Creates or replaces your vault of a kind. Returns its record id. */
async function putVault(f: Fetch, session: Session, kind: Vault['kind'], data: string, id?: string | null): Promise<string> {
  const base = `${session.server}/api/collections/vaults/records`;
  if (id) {
    try {
      const r = await call<Vault>(f, `${base}/${encodeURIComponent(id)}`, { method: 'PATCH', token: session.token, body: JSON.stringify({ data }) });
      return r.id;
    } catch (e) {
      if (!(e instanceof SyncError) || e.status !== 404) throw e;
    }
  }
  const r = await call<Vault>(f, base, { method: 'POST', token: session.token, body: JSON.stringify({ owner: session.userId, kind, data }) });
  return r.id;
}

/** All your vaults of a kind, newest first. */
async function listVaults(f: Fetch, session: Session, kind: Vault['kind']): Promise<Vault[]> {
  const q = encodeURIComponent(`kind="${kind}"`);
  const r = await call<{ items: Vault[] }>(f, `${session.server}/api/collections/vaults/records?filter=${q}&sort=-updated&perPage=50`, {
    token: session.token,
  });
  return r.items;
}

/** Reads a shared vault. No account needed: knowing the id is the permission, and the key unlocks it. */
async function getShared(f: Fetch, server: string, id: string): Promise<{ data: string; updated: string }> {
  const r = await call<Vault>(f, `${normalizeServer(server)}/api/collections/vaults/records/${encodeURIComponent(id)}`);
  return { data: r.data, updated: r.updated };
}

const deleteVault = (f: Fetch, session: Session, id: string) => remove(f, session, 'vaults', id);

async function remove(f: Fetch, session: Session, collection: string, id: string): Promise<void> {
  try {
    await call(f, `${session.server}/api/collections/${collection}/records/${encodeURIComponent(id)}`, { method: 'DELETE', token: session.token });
  } catch (e) {
    if (!(e instanceof SyncError) || e.status !== 404) throw e;
  }
}

// ---- API: collections "api_data" and "api_keys", answered by pb_hooks/api.pb.js ----

const apiUrl = (server: string) => `${server}/api/sabr/v1`;

/** A whole collection of your own records. A server without it has not been updated for the API. */
async function listAll<T>(f: Fetch, session: Session, collection: string, fields: string, sort: string): Promise<T[]> {
  try {
    const r = await call<{ items: T[] }>(f, `${session.server}/api/collections/${collection}/records?perPage=200&sort=${sort}&fields=${fields}`, { token: session.token });
    return r.items;
  } catch (e) {
    if (e instanceof SyncError && e.status === 404) throw new SyncError('This server is not set up for API keys yet. Update its pb_migrations and pb_hooks folders first.', 404);
    throw e;
  }
}

const listPublished = (f: Fetch, session: Session) =>
  listAll<{ id: string; scope: ApiScope; month: string }>(f, session, 'api_data', 'id,scope,month', 'month');

async function putPublished(f: Fetch, session: Session, doc: PublishedDoc, id?: string | null): Promise<string> {
  const base = `${session.server}/api/collections/api_data/records`;
  if (id) {
    try {
      await call(f, `${base}/${encodeURIComponent(id)}`, { method: 'PATCH', token: session.token, body: JSON.stringify({ rows: doc.rows }) });
      return id;
    } catch (e) {
      if (!(e instanceof SyncError) || e.status !== 404) throw e;
    }
  }
  return (await call<{ id: string }>(f, base, { method: 'POST', token: session.token, body: JSON.stringify({ owner: session.userId, ...doc }) })).id;
}

interface KeyRecord {
  id: string;
  name: string;
  preview: string;
  scopes: ApiScope[];
  expires: string;
  last_used: string;
}

/** PocketBase writes times as "2026-12-01 10:00:00.000Z", and an empty one as "". */
const iso = (t: string) => (t ? t.replace(' ', 'T') : null);
const keyInfo = (r: KeyRecord): ApiKeyInfo => ({ id: r.id, name: r.name, preview: r.preview, scopes: r.scopes, expires: iso(r.expires), lastUsed: iso(r.last_used) });

async function listApiKeys(f: Fetch, session: Session): Promise<ApiKeyInfo[]> {
  return (await listAll<KeyRecord>(f, session, 'api_keys', 'id,name,preview,scopes,expires,last_used', '-created')).map(keyInfo);
}

async function createApiKey(f: Fetch, session: Session, key: Parameters<Backend['createApiKey']>[2]): Promise<ApiKeyInfo> {
  const r = await call<KeyRecord>(f, `${session.server}/api/collections/api_keys/records`, {
    method: 'POST',
    token: session.token,
    body: JSON.stringify({ owner: session.userId, name: key.name, preview: key.preview, key_hash: key.hash, scopes: key.scopes, expires: key.expires ?? '' }),
  });
  return keyInfo(r);
}

export const pocketbase: Backend = {
  signIn,
  signUp,
  refresh,
  putVault,
  listVaults,
  getShared,
  deleteVault,
  apiUrl,
  listPublished,
  putPublished,
  deletePublished: (f, session, id) => remove(f, session, 'api_data', id),
  listApiKeys,
  createApiKey,
  deleteApiKey: (f, session, id) => remove(f, session, 'api_keys', id),
};
