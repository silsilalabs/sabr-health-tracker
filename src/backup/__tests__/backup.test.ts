import { beforeEach, describe, expect, it, vi } from 'vitest';

// Fake files: a folder holds names; each File records what happened to it.
const fs = vi.hoisted(() => {
  const log: string[] = [];
  class File {
    name: string;
    uri: string;
    exists = true;
    content = '';
    constructor(dirOrName: unknown, name?: string) {
      this.name = name ?? String(dirOrName);
      this.uri = `file://${this.name}`;
      if (dirOrName === 'cache') {
        this.exists = false;
        state.cache.push(this);
      }
    }
    create() {
      log.push(`create ${this.name}`);
      this.exists = true;
    }
    write(text: string) {
      if (state.failWrite) throw new Error('disk full');
      log.push(`write ${this.name}`);
      this.content = text;
    }
    delete() {
      log.push(`delete ${this.name}`);
      this.exists = false;
    }
  }
  const state = { failWrite: false, folder: [] as File[], cache: [] as File[] };
  class Directory {
    constructor(public uri: string) {}
    list() {
      const target = this.uri === 'cache' ? state.cache : state.folder;
      return target.filter((f) => f.exists);
    }
    createFile(name: string) {
      log.push(`create ${name}`);
      const f = new File(name);
      state.folder.push(f);
      return f;
    }
  }
  return { log, state, File, Directory };
});

vi.mock('expo-file-system', () => ({ File: fs.File, Directory: fs.Directory, Paths: { cache: 'cache' } }));
vi.mock('expo-secure-store', () => ({ getItemAsync: vi.fn(async () => 'pw') }));
vi.mock('expo-sharing', () => ({ shareAsync: vi.fn(async () => undefined) }));
vi.mock('../../sync/random', () => ({}));
vi.mock('../../privacy', () => ({ cloudAllowed: () => true }));
vi.mock('../drive', () => ({ driveAccount: () => null, uploadToDrive: vi.fn() }));
vi.mock('../crypto', () => ({
  isLockedBackup: () => false,
  unlockBackup: vi.fn(),
  lockBackup: vi.fn(async (plain: string) => {
    fs.log.push('lock');
    return `locked:${plain}`;
  }),
}));
vi.mock('../../db/repo', () => ({
  exportAll: () => '{"app":"med-tracker"}',
  getSettings: () => ({ autoBackup: { target: 'folder', folderUri: 'content://folder' } }),
  setKv: vi.fn(),
  getKv: () => null,
}));

const Sharing = await import('expo-sharing');
const crypto = await import('../crypto');
const repo = await import('../../db/repo');
const { cleanSharedBackupCache, runAutoBackup, shareBackup } = await import('../backup');

const existing = (...names: string[]) => (fs.state.folder = names.map((n) => new fs.File(n)));
const cached = (...names: string[]) => (fs.state.cache = names.map((n) => new fs.File(n)));
const names = () => fs.state.folder.filter((f) => f.exists).map((f) => f.name).sort();
const cacheNames = () => fs.state.cache.filter((f) => f.exists).map((f) => f.name).sort();

beforeEach(() => {
  fs.log.length = 0;
  fs.state.failWrite = false;
  fs.state.cache = [];
  vi.clearAllMocks();
});

describe('runAutoBackup to a folder', () => {
  it('leaves everything alone when locking fails', async () => {
    existing('sabr-backup-2026-12-10.sabr');
    vi.mocked(crypto.lockBackup).mockRejectedValueOnce(new Error('no'));
    await expect(runAutoBackup()).rejects.toThrow('no');
    expect(fs.log).toEqual([]);
    expect(names()).toEqual(['sabr-backup-2026-12-10.sabr']);
    expect(repo.setKv).not.toHaveBeenCalled();
  });

  it('removes its partial file and keeps the old backups when writing fails', async () => {
    existing('sabr-backup-2026-12-01.sabr', 'sabr-backup-2026-12-02.sabr', 'sabr-backup-2026-12-03.sabr', 'sabr-backup-2026-12-04.sabr');
    fs.state.failWrite = true;
    await expect(runAutoBackup()).rejects.toThrow('disk full');
    expect(names()).toEqual(['sabr-backup-2026-12-01.sabr', 'sabr-backup-2026-12-02.sabr', 'sabr-backup-2026-12-03.sabr', 'sabr-backup-2026-12-04.sabr']);
    expect(fs.log.filter((l) => l.startsWith('delete'))).toHaveLength(1);
    expect(repo.setKv).not.toHaveBeenCalled();
  });

  it('locks first, writes a new file, then keeps only the newest four', async () => {
    existing('sabr-backup-2026-12-01.sabr', 'sabr-backup-2026-12-02.sabr', 'sabr-backup-2026-12-03.sabr', 'sabr-backup-2026-12-09.sabr', 'notes.txt');
    await runAutoBackup();
    const created = fs.log.find((l) => l.startsWith('create'))!.slice('create '.length);
    expect(created).toMatch(/^sabr-backup-\d{4}-\d{2}-\d{2}-\d{6}\.sabr$/);
    expect(fs.log.slice(0, 3)).toEqual(['lock', `create ${created}`, `write ${created}`]);
    expect(fs.log.slice(3)).toEqual(['delete sabr-backup-2026-12-01.sabr']);
    expect(names()).toEqual(['notes.txt', 'sabr-backup-2026-12-02.sabr', 'sabr-backup-2026-12-03.sabr', 'sabr-backup-2026-12-09.sabr', created].sort());
    expect(fs.state.folder.find((f) => f.name === created)?.content).toBe('locked:{"app":"med-tracker"}');
    expect(repo.setKv).toHaveBeenCalledWith('last_backup_auto', expect.any(String));
  });

  it('treats an older same-day backup without a time as older', async () => {
    const today = new Date();
    const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    existing('sabr-backup-2000-01-01.sabr', 'sabr-backup-2000-01-02.sabr', 'sabr-backup-2000-01-03.sabr', `sabr-backup-${key}.sabr`);
    await runAutoBackup();
    expect(fs.log.filter((l) => l.startsWith('delete'))).toEqual(['delete sabr-backup-2000-01-01.sabr']);
  });
});

describe('shareBackup', () => {
  it('cleans earlier exports, shares a locked file, and keeps it for the recipient to finish reading', async () => {
    cached('sabr-backup-2026-12-01.json', 'rxnorm-names.json');
    await shareBackup('pw');
    expect(Sharing.shareAsync).toHaveBeenCalledWith(expect.stringMatching(/\.sabr$/), expect.objectContaining({ mimeType: 'application/octet-stream' }));
    expect(fs.log[0]).toBe('lock');
    expect(fs.log).toContain('delete sabr-backup-2026-12-01.json');
    expect(fs.log.at(-1)).toMatch(/^write .*\.sabr$/);
    expect(cacheNames()).toContain('rxnorm-names.json');
    expect(cacheNames().some((n) => n.endsWith('.sabr'))).toBe(true);
  });

  it('removes the plain JSON from the cache when sharing fails', async () => {
    vi.mocked(Sharing.shareAsync).mockRejectedValueOnce(new Error('cancelled'));
    await expect(shareBackup(null)).rejects.toThrow('cancelled');
    expect(crypto.lockBackup).not.toHaveBeenCalled();
    expect(fs.log.some((l) => /^write .*\.json$/.test(l))).toBe(true);
    expect(fs.log.at(-1)).toMatch(/^delete .*\.json$/);
    expect(cacheNames()).toEqual([]);
  });

  it('cleanSharedBackupCache removes stale backup exports without touching other cache files', () => {
    cached('sabr-backup-2026-12-01.json', 'sabr-backup-2026-12-02.sabr', 'rxnorm-names.json');
    cleanSharedBackupCache();
    expect(cacheNames()).toEqual(['rxnorm-names.json']);
  });
});
