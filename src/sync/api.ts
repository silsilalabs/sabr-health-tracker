/**
 * The API for your own programs. Off by default, and separate from the encrypted backup:
 * a program can't open that, so the phone also uploads the kinds of data you pick in
 * readable form, and the server hands them to programs that have one of your API keys.
 * Read only: programs can't change anything in Sabr.
 */
import * as Crypto from 'expo-crypto';
import * as repo from '../db/repo';
import { toDateKey } from '../domain/dates';
import { API_SCOPES, buildPublished, publishedFrom, type ApiScope } from '../domain/publish';
import { cloudAllowed } from '../privacy';
import { SyncError, type ApiKeyInfo, type Session } from './backend';
import { newKey } from './crypto';
import { backendFor, f, freshSession, getSession, withSession } from './session';

/** What this phone last put on the server: id and fingerprint of each month. Stays on the phone. */
const STATE = 'sync_api_state';
const ERROR = 'sync_api_error';
const LAST = 'last_share_api';

type State = Record<string, { id: string; hash: string }>;

const sha256 = (s: string) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, s);

export function lastPublished(): string | null {
  return repo.getKv(LAST);
}

export function publishError(): string | null {
  return repo.getKv(ERROR);
}

async function mustSession(): Promise<Session> {
  const s = await freshSession();
  if (!s) throw new Error('Sign in to your server first.');
  return s;
}

// One change to the server's copy at a time, so turning it off can't race an upload.
let queue: Promise<unknown> = Promise.resolve();
function inTurn<T>(fn: () => Promise<T>): Promise<T> {
  const p = queue.then(fn);
  queue = p.catch(() => {});
  return p;
}

/** Makes the server's copy match what you picked: uploads changed months, deletes the rest. Never rejects. */
export function publishApi(): Promise<void> {
  return inTurn(async () => {
    try {
      const st = repo.getSettings();
      if (!st.sync.enabled || !st.sync.api.enabled || !cloudAllowed()) return;
      const now = new Date();
      const today = toDateKey(now);
      const from = publishedFrom(today);
      const docs = buildPublished({
        scopes: st.sync.api.scopes,
        meds: repo.getMeds(),
        logs: repo.getLogs(from, today),
        readings: repo.getReadings(from, today),
        notes: repo.getNotes(from, today),
        nights: repo.getNights(from, today),
        now,
        windowMinutes: st.onTimeWindowMinutes,
      });
      const done = await withSession(async (s) => {
        const api = backendFor(s.backend);
        const saved = repo.getKv(STATE);
        const state: State = saved
          ? JSON.parse(saved)
          : Object.fromEntries((await api.listPublished(f, s)).map((d) => [`${d.scope}|${d.month}`, { id: d.id, hash: '' }]));
        const save = () => repo.setKv(STATE, JSON.stringify(state), false);
        // What is no longer picked goes first, in case the uploads fail.
        const wanted = new Set(docs.map((d) => `${d.scope}|${d.month}`));
        for (const k of Object.keys(state).filter((x) => !wanted.has(x))) {
          await api.deletePublished(f, s, state[k].id);
          delete state[k];
          save();
        }
        for (const d of docs) {
          const k = `${d.scope}|${d.month}`;
          const hash = await sha256(JSON.stringify(d.rows));
          if (state[k]?.hash === hash) continue;
          state[k] = { id: await api.putPublished(f, s, d, state[k]?.id), hash };
          save();
        }
        save();
        return true;
      });
      if (!done) return;
      repo.setKv(LAST, new Date().toISOString(), false);
      repo.deleteKv(ERROR);
    } catch (e) {
      // Refused: another phone on this account may have made the same month. Look again next time.
      if (e instanceof SyncError && e.status === 400) repo.deleteKv(STATE);
      repo.setKv(ERROR, e instanceof Error ? e.message : String(e), false);
    }
  });
}

/** Turns the API on, or changes what it may show. */
export async function setApiScopes(scopes: ApiScope[]): Promise<void> {
  const s = await mustSession();
  // Fails here, before anything changes, on a server that has no API.
  if (!repo.getSettings().sync.api.enabled) await backendFor(s.backend).listPublished(f, s);
  const st = repo.getSettings();
  repo.saveSettings({ ...st, sync: { ...st.sync, enabled: true, api: { enabled: true, scopes: API_SCOPES.map((x) => x.scope).filter((x) => scopes.includes(x)) } } });
  await publishApi();
  const err = publishError();
  if (err) throw new Error(`${err} Sabr will try again by itself. Until then the server keeps what it had.`);
}

/** Turns the API off: deletes every key, then everything readable. If that fails it stays on, to be tried again. */
export function withdrawApi(): Promise<void> {
  return inTurn(async () => {
    try {
      const s = await mustSession();
      const api = backendFor(s.backend);
      for (const k of await api.listApiKeys(f, s)) await api.deleteApiKey(f, s, k.id);
      for (const d of await api.listPublished(f, s)) await api.deletePublished(f, s, d.id);
    } catch (e) {
      throw new Error(`Could not remove your API data from the server, so it is still on. ${e instanceof Error ? e.message : ''}`.trim());
    } finally {
      repo.deleteKv(STATE);
    }
    repo.deleteKv(LAST);
    repo.deleteKv(ERROR);
    const st = repo.getSettings();
    repo.saveSettings({ ...st, sync: { ...st.sync, api: { enabled: false, scopes: [] } } });
  });
}

// ---- keys ----

export async function apiAddress(): Promise<string | null> {
  const s = await getSession();
  return s ? backendFor(s.backend).apiUrl(s.server) : null;
}

export async function listKeys(): Promise<ApiKeyInfo[]> {
  const s = await mustSession();
  return backendFor(s.backend).listApiKeys(f, s);
}

/** Makes a key. It is made on this phone and returned once; the server only gets its hash. */
export async function createKey(o: { name: string; scopes: ApiScope[]; days: number | null }): Promise<{ key: string; info: ApiKeyInfo }> {
  const name = o.name.trim();
  if (!name || !o.scopes.length) throw new Error('Give the key a name and choose what it can read.');
  const s = await mustSession();
  const key = `sabr_${newKey()}`;
  const info = await backendFor(s.backend).createApiKey(f, s, {
    name,
    preview: `${key.slice(0, 9)}...${key.slice(-4)}`,
    hash: await sha256(key),
    scopes: o.scopes,
    expires: o.days ? new Date(Date.now() + o.days * 86400_000).toISOString() : null,
  });
  return { key, info };
}

export async function deleteKey(id: string): Promise<void> {
  const s = await mustSession();
  await backendFor(s.backend).deleteApiKey(f, s, id);
}
