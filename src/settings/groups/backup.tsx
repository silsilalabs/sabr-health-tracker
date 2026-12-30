import { backupStuck } from '../../sync/engine';
import { link } from '../rows';
import type { SettingsGroup } from '../types';

export const backupGroup: SettingsGroup = {
  id: 'backup',
  title: 'Backup and sharing',
  icon: 'cloud-outline',
  blurb: 'Backups, sync, and people you look after',
  summary: (s) =>
    [s.autoBackup.enabled ? 'Automatic backup on' : null, s.sync.enabled ? 'Sync on' : null].filter(Boolean).join(' · ') || 'Nothing leaves this phone',
  sections: [
    {
      items: [
        link({
          id: 'backupRestore',
          title: 'Backup and restore',
          hint: 'Save a password-locked file to your phone or Google Drive, by hand or automatically.',
          keywords: ['backup', 'restore', 'export', 'import', 'google drive', 'google', 'sign in', 'file', 'automatic', 'weekly', 'new phone', 'password'],
          icon: 'cloud-download-outline',
          href: '/backup',
          summary: (s) =>
            s.autoBackup.enabled
              ? s.autoBackup.target === 'drive'
                ? 'Automatic backup to Google Drive'
                : s.autoBackup.folderName
                  ? `Automatic backup to ${s.autoBackup.folderName}`
                  : null
              : null,
        }),
        link({
          id: 'sync',
          title: 'Sync and sharing',
          hint: 'End-to-end encrypted backup and sharing, on the Sabr server or your own. Off until you set it up.',
          keywords: ['sync', 'server', 'pocketbase', 'share', 'caregiver', 'family', 'encrypted', 'share code', 'cloud', 'account', 'online backup', 'sabr server'],
          icon: 'lock-closed-outline',
          href: '/sync',
          summary: (s) =>
            s.fullyLocal && s.sync.enabled
              ? 'Paused while Fully local is on'
              : backupStuck()
              ? 'Backups are not going through. Tap to see why.'
              : s.sync.enabled
              ? [s.sync.backup ? 'Automatic encrypted backup on' : null, s.sync.share ? 'Sharing with a caregiver' : null].filter(Boolean).join(' · ') ||
                'Signed in'
              : 'Off. Nothing leaves this phone.',
        }),
        link({
          id: 'apiKeys',
          title: 'API keys',
          hint: 'Let your own programs read what you pick, such as doses or readings. Off until you set it up.',
          keywords: ['api', 'key', 'token', 'developer', 'export', 'spreadsheet', 'dashboard', 'home assistant', 'script', 'integration', 'webhook'],
          advanced: true,
          icon: 'key-outline',
          href: '/api-keys',
          summary: (s) => (s.sync.api.enabled ? (s.fullyLocal ? 'Paused while Fully local is on' : 'On. What you picked is readable on your server.') : null),
        }),
        link({
          id: 'care',
          feature: 'caregiving',
          title: 'People I look after',
          hint: 'See whether a family member took their doses, with the code they send you.',
          keywords: ['caregiver', 'family', 'parent', 'follow', 'child', 'missed alert'],
          icon: 'people-outline',
          href: '/care',
        }),
      ],
    },
  ],
};
