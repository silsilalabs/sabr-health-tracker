import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = new Map<string, string>();
const kv = new Map<string, string>();
let settings: { fullyLocal: boolean; sync: { enabled: boolean; backup: boolean; share: boolean; shareAs: string; shareNames: boolean; api: { enabled: boolean; scopes: string[] } } };
let meds = ['Panadol'];
const refresh = vi.fn();
let notes: { date: string; mood: number; symptoms: string[]; text: string }[] = [];
let server: { keys: string[]; docs: { id: string; scope: string; month: string }[]; puts: string[] };
let clock = 0; // every export has its own time, as in the app
let changed = () => {};
const deleteVault = vi.fn();
const putVault = vi.fn();

vi.mock('expo-secure-store', () => ({
  getItemAsync: async (k: string) => store.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void store.set(k, v),
  deleteItemAsync: async (k: string) => void store.delete(k),
}));
vi.mock('expo-notifications', () => ({}));
vi.mock('../random', () => ({}));
vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
vi.mock('../../notifications/reminders', () => ({ CHANNEL_ID: 'x' }));
vi.mock('../../db/repo', () => ({
  getKv: (k: string) => kv.get(k) ?? null,
  setKv: (k: string, v: string) => void kv.set(k, v),
  deleteKv: (k: string) => void kv.delete(k),
  getSettings: () => settings,
  saveSettings: (s: typeof settings) => void (settings = s),
  getMeds: () => [],
  getLogs: () => [],
  getReadings: () => [],
  getNotes: () => notes,
  getNights: () => [],
  exportAll: () => JSON.stringify({ exportedAt: new Date(clock++).toISOString(), data: meds }, null, 2),
  subscribe: (l: () => void) => ((changed = l), () => {}),
}));
vi.mock('../../privacy', () => ({ assertCloudAllowed: () => {}, cloudAllowed: () => true }));
vi.mock('expo-crypto', async () => {
  const { createHash } = await import('node:crypto');
  return {
    CryptoDigestAlgorithm: { SHA256: 'sha256' },
    digestStringAsync: async (alg: string, s: string) => createHash(alg).update(s).digest('hex'),
  };
});
vi.mock('../pocketbase', () => ({
  pocketbase: {
    refresh: (...a: unknown[]) => refresh(...a),
    listApiKeys: async () => server.keys.map((id) => ({ id })),
    deleteApiKey: async (_f: unknown, _s: unknown, id: string) => void (server.keys = server.keys.filter((k) => k !== id)),
    listPublished: async () => server.docs.map((d) => ({ ...d })),
    putPublished: async (_f: unknown, _s: unknown, d: { scope: string; month: string }, id?: string) => {
      server.puts.push(`${d.scope} ${d.month}`);
      if (!id) server.docs.push({ id: `d${server.puts.length}`, scope: d.scope, month: d.month });
      return id ?? `d${server.puts.length}`;
    },
    deletePublished: async (_f: unknown, _s: unknown, id: string) => void (server.docs = server.docs.filter((d) => d.id !== id)),
    deleteVault: (...a: unknown[]) => deleteVault(...a),
    putVault: (...a: unknown[]) => putVault(...a),
  },
}));

const { publishApi, publishError, setApiScopes, withdrawApi } = await import('../api');
const { SyncError } = await import('../backend');
const { sessionExpired, setSession } = await import('../session');
const { backupError, backupStuck, disconnect, flushBackup, pushBackup, pushShare, startSync, stopSharing, turnOnBackup } = await import('../engine');

const session = { server: 'https://pb.test', token: 't', userId: 'u1', email: 'a@b.c' };

beforeEach(async () => {
  await setSession(null); // forget that the last test's sign-in was checked
  store.clear();
  kv.clear();
  deleteVault.mockReset();
  putVault.mockReset();
  refresh.mockReset().mockImplementation(async (_f: unknown, s: object) => s);
  server = { keys: [], docs: [], puts: [] };
  notes = [];
  settings = { fullyLocal: false, sync: { enabled: true, backup: false, share: true, shareAs: 'Mum', shareNames: false, api: { enabled: false, scopes: [] } } };
  store.set('sync_session', JSON.stringify(session));
  store.set('sync_share_key', 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA');
  kv.set('share_id', 'share1');
  kv.set('last_share', 'then');
});

describe('stopSharing', () => {
  it('removes the server copy and forgets the id and key', async () => {
    await stopSharing();
    expect(deleteVault).toHaveBeenCalledWith(expect.any(Function), session, 'share1');
    expect(kv.has('share_id')).toBe(false);
    expect(kv.has('last_share')).toBe(false);
    expect(store.has('sync_share_key')).toBe(false);
    expect(settings.sync.share).toBe(false);
  });

  it('keeps everything when the server delete fails, so it can be retried', async () => {
    deleteVault.mockRejectedValue(new Error('offline'));
    await expect(stopSharing()).rejects.toThrow(/still on/);
    expect(kv.get('share_id')).toBe('share1');
    expect(store.get('sync_share_key')).toBe('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA');
    expect(settings.sync.share).toBe(true);
  });

  it('waits for an in-flight share push before deleting the vault', async () => {
    kv.delete('share_id');
    let finishPush!: (id: string) => void;
    putVault.mockReturnValue(new Promise<string>((r) => (finishPush = r)));
    const pushing = pushShare();
    await Promise.resolve();
    const stopping = stopSharing();
    finishPush('created-mid-stop');
    await Promise.all([pushing, stopping]);
    expect(deleteVault).toHaveBeenCalledWith(expect.any(Function), session, 'created-mid-stop');
    expect(kv.has('share_id')).toBe(false);
    expect(settings.sync.share).toBe(false);
  });

  it('needs a session to remove a shared status', async () => {
    store.delete('sync_session');
    await expect(stopSharing()).rejects.toThrow(/Sign in/);
    expect(kv.get('share_id')).toBe('share1');
  });
});

describe('disconnect(false)', () => {
  it('removes the shared status and signs out', async () => {
    await disconnect(false);
    expect(deleteVault).toHaveBeenCalledWith(expect.any(Function), session, 'share1');
    expect(kv.has('share_id')).toBe(false);
    expect(store.has('sync_session')).toBe(false);
    expect(store.has('sync_share_key')).toBe(false);
    expect(settings.sync).toMatchObject({ enabled: false, share: false });
  });

  it('stays signed in with the share kept when the delete fails', async () => {
    deleteVault.mockRejectedValue(new Error('offline'));
    await expect(disconnect(false)).rejects.toThrow(/still signed in/);
    expect(kv.get('share_id')).toBe('share1');
    expect(store.has('sync_session')).toBe(true);
    expect(store.get('sync_share_key')).toBe('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA');
    expect(settings.sync.share).toBe(true);
  });
});

describe('automatic backup', () => {
  beforeEach(() => {
    settings.sync = { ...settings.sync, backup: true, share: false };
    kv.delete('share_id');
    meds = ['Panadol'];
    putVault.mockResolvedValue('backup1');
  });

  it('uploads the first time, then only after something changed', async () => {
    await pushBackup();
    await pushBackup();
    expect(putVault).toHaveBeenCalledTimes(1);
    meds = ['Panadol', 'Glucophage'];
    await pushBackup();
    expect(putVault).toHaveBeenCalledTimes(2);
    expect(putVault.mock.calls[1][4]).toBe('backup1');
    expect(putVault.mock.calls[1][3]).not.toContain('Glucophage');
  });

  it('uploads unchanged data when asked to back up now', async () => {
    await pushBackup();
    await pushBackup(true);
    expect(putVault).toHaveBeenCalledTimes(2);
  });

  it('tries again after a failure, and says what went wrong until then', async () => {
    putVault.mockRejectedValueOnce(new Error('offline'));
    await pushBackup();
    expect(backupError()).toBe('offline');
    expect(backupStuck()).toBe(true); // never backed up at all
    await pushBackup();
    expect(putVault).toHaveBeenCalledTimes(2);
    expect(backupError()).toBeNull();
    expect(backupStuck()).toBe(false);
  });

  it('only calls backups stuck after days of failing', async () => {
    await pushBackup();
    meds = [];
    putVault.mockRejectedValue(new Error('offline'));
    await pushBackup();
    expect(backupStuck()).toBe(false);
    expect(backupStuck(new Date(Date.now() + 4 * 86400_000))).toBe(true);
  });

  it('never makes two backups when two uploads start together', async () => {
    await Promise.all([pushBackup(true), pushBackup(true)]);
    expect(putVault.mock.calls.map((c) => c[4])).toEqual([null, 'backup1']);
  });

  it('stays off until turned on', async () => {
    settings.sync.backup = false;
    await pushBackup(true);
    expect(putVault).not.toHaveBeenCalled();
    await turnOnBackup();
    expect(settings.sync.backup).toBe(true);
    expect(putVault).toHaveBeenCalledTimes(1);
  });

  it('uploads a waiting change when you leave the app, and does nothing without one', async () => {
    startSync();
    await flushBackup();
    expect(putVault).not.toHaveBeenCalled();
    changed();
    await flushBackup();
    expect(putVault).toHaveBeenCalledTimes(1);
  });

  it('deletes a backup that was still uploading when you signed out and wiped', async () => {
    let finish!: (id: string) => void;
    putVault.mockReturnValue(new Promise<string>((r) => (finish = r)));
    const pushing = pushBackup();
    await vi.waitFor(() => expect(putVault).toHaveBeenCalled());
    const out = disconnect(true);
    finish('late');
    await Promise.all([pushing, out]);
    expect(deleteVault).toHaveBeenCalledWith(expect.any(Function), session, 'late');
    expect(kv.has('sync_backup_hash')).toBe(false);
  });
});

describe('an expired sign-in', () => {
  beforeEach(() => {
    refresh.mockRejectedValue(new SyncError('Signed out.', 401));
  });

  it('never makes a sign-out look like it removed things', async () => {
    await expect(disconnect(false)).rejects.toThrow(/still signed in/);
    expect(deleteVault).not.toHaveBeenCalled();
    expect(sessionExpired()).toBe(true);
    expect(settings.sync.share).toBe(true);
  });

  it('can still be dropped on this phone', async () => {
    await disconnect(false, true);
    expect(store.has('sync_session')).toBe(false);
    expect(sessionExpired()).toBe(false);
  });
});

describe('the API', () => {
  const today = new Date().toISOString().slice(0, 7);
  beforeEach(() => {
    notes = [{ date: `${today}-01`, mood: 4, symptoms: [], text: 'private words' }];
  });

  it('sends nothing until something is picked', async () => {
    await publishApi();
    expect(server.puts).toEqual([]);
  });

  it('uploads what is picked, then only what changed', async () => {
    await setApiScopes(['mood', 'medicines']);
    expect(server.puts).toEqual(['medicines ', `mood ${today}`]);
    await publishApi();
    expect(server.puts).toHaveLength(2);
    notes[0].mood = 2;
    await publishApi();
    expect(server.puts).toHaveLength(3);
    expect(server.docs).toHaveLength(2);
  });

  it('deletes from the server what is no longer picked, also after a reinstall', async () => {
    await setApiScopes(['mood', 'medicines']);
    kv.delete('sync_api_state');
    await setApiScopes(['medicines']);
    expect(server.docs.map((d) => d.scope)).toEqual(['medicines']);
  });

  it('turning it off removes keys and data', async () => {
    await setApiScopes(['mood']);
    server.keys = ['k1', 'k2'];
    await withdrawApi();
    expect(server.keys).toEqual([]);
    expect(server.docs).toEqual([]);
    expect(settings.sync.api).toEqual({ enabled: false, scopes: [] });
  });

  it('signing out takes it down too, and stays signed in when it cannot', async () => {
    await setApiScopes(['mood']);
    server.keys = ['k1'];
    await setSession({ ...session, token: 'old' });
    refresh.mockRejectedValue(new SyncError('Signed out.', 401));
    await expect(disconnect(false)).rejects.toThrow(/still signed in/);
    expect(server.docs).toHaveLength(1);
    refresh.mockImplementation(async (_f: unknown, s: object) => s);
    await disconnect(false);
    expect(server.docs).toEqual([]);
    expect(server.keys).toEqual([]);
    expect(store.has('sync_session')).toBe(false);
    expect(publishError()).toBeNull();
  });
});
