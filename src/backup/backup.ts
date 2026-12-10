import '../sync/random';
import { Directory, File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import * as Sharing from 'expo-sharing';
import { diffDays, toDateKey } from '../domain/dates';
import * as repo from '../db/repo';
import { cloudAllowed } from '../privacy';
import { isLockedBackup, lockBackup, unlockBackup } from './crypto';
import { driveAccount, uploadToDrive } from './drive';

// Backups are files you keep yourself: shared to wherever you like (Files, Google Drive,
// a USB stick), or written on a schedule to a folder you picked or (if you connect it) your
// own Google Drive. Files going to Drive are always password-locked first.

const AUTO_PASSWORD = 'auto_backup_password';
const LAST_AUTO = 'last_backup_auto';
const KEEP_AUTO_FILES = 4;
const PREFIX = 'sabr-backup-';

function backupFileName(locked: boolean, date = new Date()): string {
  return `${PREFIX}${toDateKey(date)}${locked ? '.sabr' : '.json'}`;
}

/** The backup as text: locked with the password, or plain JSON when there's none. */
async function makeBackup(password: string | null): Promise<string> {
  const plain = repo.exportAll();
  return password ? lockBackup(plain, password) : plain;
}

/** Locks a backup with the password and uploads it to your Google Drive. */
export async function saveToDrive(password: string) {
  if (!password) throw new Error('Backups going to Google Drive need a password.');
  await uploadToDrive(backupFileName(true), await makeBackup(password));
}

/** Removes previously shared backup files from the cache, after recipients have finished reading them. */
export function cleanSharedBackupCache(): void {
  try {
    for (const item of new Directory(Paths.cache).list()) {
      if (item instanceof File && (item.name ?? '').startsWith(PREFIX)) {
        try {
          item.delete();
        } catch {
          // Still in use or already gone.
        }
      }
    }
  } catch {
    // Nothing cached yet.
  }
}

/** Saves a backup to the cache and opens the share sheet so it can go anywhere. */
export async function shareBackup(password: string | null) {
  const locked = !!password;
  const payload = await makeBackup(password);
  // Clear earlier exports first, and keep this one after the chooser returns so Android
  // recipients (Drive, Files, email) can finish reading the FileProvider URI asynchronously.
  // Stale exports are removed on the next app launch by cleanSharedBackupCache().
  cleanSharedBackupCache();
  const file = new File(Paths.cache, backupFileName(locked));
  try {
    if (file.exists) file.delete();
    file.create();
    file.write(payload);
    await Sharing.shareAsync(file.uri, { mimeType: locked ? 'application/octet-stream' : 'application/json', dialogTitle: 'Save your backup' });
  } catch (e) {
    try {
      if (file.exists) file.delete();
    } catch {}
    throw e;
  }
}

export function needsPassword(text: string): boolean {
  return isLockedBackup(text);
}

/** Replaces everything in the app with the backup. Throws a readable message on failure. */
export async function restoreBackup(text: string, password: string | null) {
  const plain = isLockedBackup(text) ? await unlockBackup(text, password ?? '') : text;
  repo.importAll(plain);
}

// ---- automatic backup to a folder or Google Drive ----

export async function pickBackupFolder(): Promise<{ uri: string; name: string } | null> {
  try {
    const dir = await Directory.pickDirectoryAsync();
    if (!dir) return null;
    const name = dir.name || decodeURIComponent(dir.uri.split('/').pop() ?? '').replace(/^primary:/, '') || 'Chosen folder';
    return { uri: dir.uri, name };
  } catch (e) {
    if (String(e).toLowerCase().includes('cancel')) return null;
    throw e;
  }
}

export async function setAutoBackupPassword(password: string | null) {
  if (password) await SecureStore.setItemAsync(AUTO_PASSWORD, password);
  else await SecureStore.deleteItemAsync(AUTO_PASSWORD);
}

export async function hasAutoBackupPassword(): Promise<boolean> {
  return !!(await SecureStore.getItemAsync(AUTO_PASSWORD));
}

export function lastAutoBackup(): string | null {
  return repo.getKv(LAST_AUTO);
}

/** Whether the chosen place for automatic backups is set up (and allowed right now). */
export function autoBackupReady(s = repo.getSettings().autoBackup): boolean {
  return s.target === 'drive' ? !!driveAccount() && cloudAllowed() : !!s.folderUri;
}

/** Writes a backup to the chosen folder or Drive now, and keeps only the newest few there. */
export async function runAutoBackup(): Promise<void> {
  const s = repo.getSettings().autoBackup;
  if (s.target === 'drive' && !driveAccount()) throw new Error('Connect Google Drive first.');
  const password = await SecureStore.getItemAsync(AUTO_PASSWORD);
  if (!password) throw new Error('Set a backup password first.');
  if (s.target === 'drive') {
    await uploadToDrive(backupFileName(true), await makeBackup(password), KEEP_AUTO_FILES);
    repo.setKv(LAST_AUTO, new Date().toISOString());
    return;
  }
  if (!s.folderUri) throw new Error('Choose a folder first.');
  // Lock first and write to a new file, so a failure never costs an earlier good backup.
  const payload = await makeBackup(password);
  const dir = new Directory(s.folderUri);
  const old = dir.list().filter((x): x is File => x instanceof File && (x.name ?? '').startsWith(PREFIX));
  const now = new Date();
  const time = [now.getHours(), now.getMinutes(), now.getSeconds()].map((n) => String(n).padStart(2, '0')).join('');
  const file = dir.createFile(`${PREFIX}${toDateKey(now)}-${time}.sabr`, 'application/octet-stream');
  try {
    file.write(payload);
  } catch (e) {
    try {
      file.delete();
    } catch {}
    throw e;
  }
  // Newest first by name without the extension, so "2026-12-10" counts as older than "2026-12-10-093000".
  const stem = (f: File) => (f.name ?? '').replace(/\.(sabr|json)$/, '');
  const rest = old.filter((f) => f.exists).sort((a, b) => (stem(a) < stem(b) ? 1 : -1));
  for (const f of rest.slice(KEEP_AUTO_FILES - 1)) {
    try {
      f.delete();
    } catch {
      // A file someone else made read-only; leave it.
    }
  }
  repo.setKv(LAST_AUTO, new Date().toISOString());
}

/** Runs the weekly backup when it's due. Quiet on failure; Settings shows the last good one. */
export async function autoBackupIfDue(now = new Date()): Promise<boolean> {
  const s = repo.getSettings().autoBackup;
  if (!s.enabled || !autoBackupReady(s)) return false;
  const last = lastAutoBackup();
  if (last && diffDays(toDateKey(new Date(last)), toDateKey(now)) < s.everyDays) return false;
  try {
    await runAutoBackup();
    return true;
  } catch (e) {
    repo.setKv('last_backup_error', String(e instanceof Error ? e.message : e), false);
    return false;
  }
}
