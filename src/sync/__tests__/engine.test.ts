import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = new Map<string, string>();
const kv = new Map<string, string>();
let settings: { fullyLocal: boolean; sync: { enabled: boolean; backup: boolean; share: boolean; shareAs: string; shareNames: boolean } };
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
  subscribe: () => () => {},
}));
vi.mock('../../privacy', () => ({ assertCloudAllowed: () => {}, cloudAllowed: () => true }));
vi.mock('../pocketbase', () => ({
  deleteVault: (...a: unknown[]) => deleteVault(...a),
  putVault: (...a: unknown[]) => putVault(...a),
}));

const { disconnect, pushShare, stopSharing } = await import('../engine');

const session = { server: 'https://pb.test', token: 't', userId: 'u1', email: 'a@b.c' };

beforeEach(() => {
  store.clear();
  kv.clear();
  deleteVault.mockReset();
  putVault.mockReset();
  settings = { fullyLocal: false, sync: { enabled: true, backup: false, share: true, shareAs: 'Mum', shareNames: false } };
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
