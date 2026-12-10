import { beforeEach, describe, expect, it, vi } from 'vitest';

// A small in-memory stand-in for SQLite: just the statements exportAll/importAll/getKv use.
type Row = Record<string, unknown>;
let tables: Record<string, Row[]> = {};
let deletes = 0;

const params = (args: unknown[]) => (args.length === 1 && Array.isArray(args[0]) ? args[0] : args);
const fakeDb = {
  getAllSync(sql: string) {
    let m = /^SELECT \* FROM (\w+)$/.exec(sql);
    if (m) return (tables[m[1]] ?? []).map((r) => ({ ...r }));
    if (sql === 'SELECT key FROM kv') return tables.kv.map((r) => ({ key: r.key }));
    throw new Error(`unsupported: ${sql}`);
  },
  getFirstSync(sql: string, ...args: unknown[]) {
    if (sql === 'SELECT value FROM kv WHERE key = ?') {
      const r = tables.kv.find((x) => x.key === params(args)[0]);
      return r ? { value: r.value } : null;
    }
    throw new Error(`unsupported: ${sql}`);
  },
  runSync(sql: string, ...args: unknown[]) {
    const p = params(args);
    let m = /^DELETE FROM (\w+)( WHERE key = \?)?$/.exec(sql);
    if (m) {
      deletes++;
      tables[m[1]] = m[2] ? tables[m[1]].filter((r) => r.key !== p[0]) : [];
      return;
    }
    m = /^INSERT (OR REPLACE )?INTO (\w+) \(([^)]+)\) VALUES/.exec(sql);
    if (m) {
      const cols = m[3].split(', ');
      const row = Object.fromEntries(cols.map((c, i) => [c, p[i]]));
      if (m[1]) tables[m[2]] = tables[m[2]].filter((r) => r.key !== row.key);
      tables[m[2]].push(row);
      return;
    }
    throw new Error(`unsupported: ${sql}`);
  },
  withTransactionSync(fn: () => void) {
    const before = structuredClone(tables);
    try {
      fn();
    } catch (e) {
      tables = before;
      throw e;
    }
  },
};
vi.mock('../database', () => ({ getDb: () => fakeDb }));

const repo = await import('../repo');

const NAMES = ['meds', 'dose_log', 'day_summary', 'snooze', 'purchase', 'placement', 'kv', 'day_note', 'machine_night', 'reading'];
const here = { appLock: true, lockAfterMinutes: 5, hideInRecents: true, autoBackup: { enabled: true, folderUri: 'content://mine' }, fullyLocal: true, sync: { enabled: true, server: 'https://here' } };

function seed() {
  tables = Object.fromEntries(NAMES.map((t) => [t, []]));
  tables.meds = [{ id: 'm1', data: JSON.stringify({ id: 'm1', name: 'Here' }), archived: 0, created_at: '2026-01-01' }];
  tables.dose_log = [{ slot: 's1', med_id: 'm1', date: '2026-01-01', time: '08:00', status: 'taken', at: 'x', stock_used: 1, amount: null }];
  tables.kv = [
    { key: 'settings', value: JSON.stringify({ ...here, onTimeWindowMinutes: 30 }) },
    { key: 'sync_cursor', value: 'phone-only' },
  ];
  deletes = 0;
}

function backup(data: Record<string, unknown>) {
  return JSON.stringify({ app: 'med-tracker', version: 1, data });
}
const good = () => ({
  meds: [{ id: 'm2', data: JSON.stringify({ id: 'm2', name: 'Backup' }), archived: 1, created_at: '2025-01-01' }],
  dose_log: [{ slot: 's2', med_id: 'm2', date: '2025-01-02', time: '09:00', status: 'skipped', at: 'y', stock_used: 0, amount: 0.5 }],
  kv: [{ key: 'settings', value: JSON.stringify({ appLock: false, lockAfterMinutes: 0, hideInRecents: false, autoBackup: { enabled: false }, fullyLocal: false, sync: { enabled: false, server: 'https://other' }, onTimeWindowMinutes: 90 }) }],
});

beforeEach(seed);

describe('backup export and import', () => {
  it('round-trips every table, keeping phone-only kv out of the file and in the database', () => {
    tables.day_summary = [{ date: '2026-01-01', data: '{"date":"2026-01-01"}' }];
    tables.snooze = [{ grp: 'g', until: 'u' }];
    tables.purchase = [{ item_id: 'i', price: 3, at: 'a' }];
    tables.placement = [{ slot_id: 'p', item_id: 'i' }];
    tables.day_note = [{ date: '2026-01-01', data: '{"mood":3}' }];
    tables.machine_night = [{ med_id: 'm1', date: '2026-01-01', data: '{"hours":7}' }];
    tables.reading = [{ id: 'r', date: '2026-01-01', at: 'a', data: '{"value":5}' }];
    const before = structuredClone(tables);
    const json = repo.exportAll();
    expect(JSON.parse(json).data.kv.map((r: Row) => r.key)).toEqual(['settings']);

    tables = Object.fromEntries(NAMES.map((t) => [t, []]));
    tables.kv = [{ key: 'sync_cursor', value: 'phone-only' }, { key: 'settings', value: before.kv[0].value }];
    repo.importAll(json);
    for (const t of NAMES.filter((n) => n !== 'kv')) expect(tables[t]).toEqual(before[t]);
    expect(tables.kv.find((r) => r.key === 'sync_cursor')?.value).toBe('phone-only');
    expect(JSON.parse(String(tables.kv.find((r) => r.key === 'settings')?.value)).onTimeWindowMinutes).toBe(30);
  });

  it('keeps this phone\'s own settings, including sync, when restoring', () => {
    repo.importAll(backup(good()));
    expect(tables.meds.map((r) => r.id)).toEqual(['m2']);
    const s = JSON.parse(String(tables.kv.find((r) => r.key === 'settings')?.value));
    expect(s.onTimeWindowMinutes).toBe(90);
    expect(s.appLock).toBe(true);
    expect(s.lockAfterMinutes).toBe(5);
    expect(s.hideInRecents).toBe(true);
    expect(s.autoBackup.folderUri).toBe('content://mine');
    expect(s.fullyLocal).toBe(true);
    expect(s.sync).toMatchObject({ enabled: true, server: 'https://here' });
  });

  const bad: [string, string][] = [
    ['not JSON', 'nope'],
    ['wrong app', JSON.stringify({ app: 'other', data: good() })],
    ['top-level array', JSON.stringify([1])],
    ['empty data', backup({})],
    ['data null', JSON.stringify({ app: 'med-tracker', data: null })],
    ['data array', JSON.stringify({ app: 'med-tracker', data: [] })],
    ['data string', JSON.stringify({ app: 'med-tracker', data: 'x' })],
    ['missing meds', backup({ ...good(), meds: undefined })],
    ['missing dose_log', backup({ ...good(), dose_log: undefined })],
    ['missing kv', backup({ ...good(), kv: undefined })],
    ['meds not an array', backup({ ...good(), meds: 'bad' })],
    ['optional table not an array', backup({ ...good(), reading: { a: 1 } })],
    ['optional table null', backup({ ...good(), snooze: null })],
    ['row not an object', backup({ ...good(), meds: [[1]] })],
    ['empty row', backup({ ...good(), dose_log: [{}] })],
    ['unknown column', backup({ ...good(), meds: [{ ...good().meds[0], evil: 1 }] })],
    ['prototype column name', backup({ ...good(), meds: [{ ...good().meds[0], toString: 'x' }] })],
    ['missing required column', backup({ ...good(), meds: [{ id: 'm', data: '{}' }] })],
    ['null in NOT NULL column', backup({ ...good(), meds: [{ ...good().meds[0], archived: null }] })],
    ['boolean value', backup({ ...good(), meds: [{ ...good().meds[0], archived: true }] })],
    ['object value', backup({ ...good(), dose_log: [{ ...good().dose_log[0], at: {} }] })],
    ['invalid meds.data JSON', backup({ ...good(), meds: [{ ...good().meds[0], data: '{oops' }] })],
    ['meds.data not an object', backup({ ...good(), meds: [{ ...good().meds[0], data: '[1]' }] })],
    ['invalid reading.data', backup({ ...good(), reading: [{ id: 'r', date: 'd', at: 'a', data: 'null' }] })],
    ['invalid settings JSON', backup({ ...good(), kv: [{ key: 'settings', value: '{oops' }] })],
    ['settings not an object', backup({ ...good(), kv: [{ key: 'settings', value: '"x"' }] })],
  ];
  it.each(bad)('rejects %s and leaves the database untouched', (_, json) => {
    const before = structuredClone(tables);
    expect(() => repo.importAll(json)).toThrow(/not a Sabr backup|incomplete or damaged/);
    expect(deletes).toBe(0);
    expect(tables).toEqual(before);
  });
});
