/**
 * What Sabr needs from a server, whichever kind it is. The engine only talks to this, so
 * another server (Supabase, say) is one new file that implements `Backend`, plus a line in
 * `backendFor`. Everything a backend is given to store is already encrypted on the phone.
 */

export type Fetch = typeof fetch;

export type BackendKind = 'pocketbase';

export interface Session {
  /** Which kind of server this is. Missing on sign-ins saved before 0.24, which are all PocketBase. */
  backend?: BackendKind;
  server: string;
  token: string;
  userId: string;
  email: string;
}

/**
 * Any server error the app shows. The engine acts on `status`, so every backend must use:
 * 400 for a refused sign-in or sign-up, 401 or 403 for a session that is no longer valid,
 * 404 for a vault that is gone, and 0 when the server can't be reached.
 */
export class SyncError extends Error {
  constructor(
    message: string,
    readonly status = 0,
  ) {
    super(message);
  }
}

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

/** A clean https:// address (http:// only for this computer, in development), or a SyncError. */
export function normalizeServer(url: string): string {
  let s = url.trim().replace(/\/+$/, '');
  if (!s.includes('://')) s = `https://${s}`;
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    throw new SyncError('That does not look like a valid server address.');
  }
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && LOOPBACK.has(u.hostname))) {
    throw new SyncError('Server address must use https:// so your sign-in and data stay protected in transit.');
  }
  if (u.username || u.password || u.search || u.hash || s.includes('?') || s.includes('#')) {
    throw new SyncError('Server address must not include a sign-in, "?" or "#". Use just the address.');
  }
  return u.origin + u.pathname.replace(/\/+$/, '');
}

/** One stored item: an encrypted backup, or an encrypted status for caregivers. */
export interface Vault {
  id: string;
  kind: 'backup' | 'share';
  data: string;
  updated: string;
}

/** `f` is the engine's fetch, which refuses while Fully local is on. Backends must use no other. */
export interface Backend {
  /** `password` is the sign-in code made on the phone, not what the person typed (see vault.ts). */
  signIn(f: Fetch, server: string, email: string, password: string): Promise<Session>;
  signUp(f: Fetch, server: string, email: string, password: string): Promise<Session>;
  /** Extends the session. The whole returned session is saved, so tokens may change. */
  refresh(f: Fetch, session: Session): Promise<Session>;
  /** Creates or replaces your vault of a kind. Makes a new one if `id` is gone. Returns its id. */
  putVault(f: Fetch, session: Session, kind: Vault['kind'], data: string, id?: string | null): Promise<string>;
  /** All your vaults of a kind, newest first. */
  listVaults(f: Fetch, session: Session, kind: Vault['kind']): Promise<Vault[]>;
  /** Reads a shared vault without an account: knowing the id is the permission. */
  getShared(f: Fetch, server: string, id: string): Promise<{ data: string; updated: string }>;
  /** Deleting one that is already gone is fine. */
  deleteVault(f: Fetch, session: Session, id: string): Promise<void>;
}

// ---- share codes ----

/** Everything a caregiver needs to follow you: where, which record, and the key. */
export interface ShareCode {
  server: string;
  id: string;
  key: string;
}

const PREFIX = 'MT1:';

export function makeShareCode(c: ShareCode): string {
  return PREFIX + [c.server.replace(/^https:\/\//, ''), c.id, c.key].join('~');
}

export function parseShareCode(text: string): ShareCode {
  const m = text.trim().match(/MT1:([^\s]+)/);
  if (!m) throw new Error('That is not a share code. It starts with MT1:');
  const [server, id, key] = m[1].split('~');
  if (!server || !id || !key) throw new Error('This share code is incomplete. Copy the whole code.');
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id) || !/^[A-Za-z0-9_-]+=*$/.test(key)) throw new Error('This share code is damaged. Copy the whole code again.');
  return { server: normalizeServer(server), id, key };
}
