import { describe, expect, it } from 'vitest';
import { buildPublished, type ApiScope } from '../publish';
import { slotKey, setTimeRules } from '../schedule';
import type { DoseLog, Medication, Reading } from '../types';

setTimeRules(null);
const med = (id: string, over: Partial<Medication> = {}): Medication => ({
  id,
  name: `Name ${id}`,
  strength: '10 mg',
  amount: 1,
  form: 'pill',
  color: '#000',
  schedule: { pattern: { kind: 'daily' }, times: ['08:00'], startDate: '2026-12-01' },
  stock: null,
  refillAt: null,
  archived: false,
  notes: 'secret note',
  photo: 'file://photo',
  createdAt: new Date(2026, 11, 1).toISOString(),
  ...over,
});
const log = (medId: string, date: string, time: string, status: DoseLog['status'], h = 8): DoseLog => ({
  slot: slotKey(medId, date, time),
  medId,
  date,
  time,
  status,
  at: new Date(2026, 11, Number(date.slice(8)), h).toISOString(),
});
const build = (scopes: ApiScope[], over: object = {}) =>
  buildPublished({ scopes, meds: [], logs: [], readings: [], notes: [], nights: [], now: new Date(2026, 11, 4, 12), windowMinutes: 60, ...over });

describe('buildPublished', () => {
  it('gives nothing when nothing is picked', () => {
    expect(build([], { meds: [med('a')], logs: [log('a', '2026-12-01', '08:00', 'taken')] })).toEqual([]);
  });

  it('lists doses with how they went, and past ones never answered', () => {
    const docs = build(['doses'], {
      meds: [med('a')],
      logs: [log('a', '2026-12-01', '08:00', 'taken'), log('a', '2026-12-02', '08:00', 'taken', 11)],
    });
    expect(docs).toHaveLength(1);
    expect(docs[0].month).toBe('2026-12');
    expect(docs[0].rows.map((r) => [r.date, r.status, r.timing])).toEqual([
      ['2026-12-01', 'taken', 'on_time'],
      ['2026-12-02', 'taken', 'late'],
      ['2026-12-03', 'unanswered', undefined],
    ]);
  });

  it('does not count a dose as unanswered when its time has moved since', () => {
    const docs = build(['doses'], {
      meds: [med('a', { schedule: { pattern: { kind: 'daily' }, times: ['09:00'], startDate: '2026-12-01' } })],
      logs: ['01', '02', '03'].map((d) => log('a', `2026-12-${d}`, '08:00', 'taken')),
    });
    expect(docs[0].rows.map((r) => r.status)).toEqual(['taken', 'taken', 'taken']);
  });

  it('never includes notes, photos, archived medicines or machines', () => {
    const reading: Reading = { id: 'r', type: 'sugar', at: '2026-12-02T05:00:00Z', date: '2026-12-02', sugar: 101, medId: 'x', slot: 's', note: 'secret note' };
    const docs = build(['medicines', 'readings', 'mood'], {
      meds: [med('a'), med('b', { archived: true }), med('c', { machine: { type: 'cpap', parts: [] } })],
      readings: [reading],
      notes: [{ date: '2026-12-02', mood: 3, symptoms: ['Headache'], text: 'secret note' }],
    });
    expect(JSON.stringify(docs)).not.toMatch(/secret|photo/);
    expect(docs[0].rows.map((r) => r.id)).toEqual(['a']);
    expect(docs[1].rows).toEqual([{ id: 'r', type: 'sugar', at: '2026-12-02T05:00:00Z', date: '2026-12-02', sugar: 101 }]);
    expect(docs[2].rows).toEqual([{ date: '2026-12-02', mood: 3, symptoms: ['Headache'] }]);
  });

  it('includes measurements with their metric value', () => {
    const readings: Reading[] = [{ id: 'w', type: 'weight', at: '2026-12-03T05:00:00Z', date: '2026-12-03', value: 72.5 }];
    expect(build(['readings'], { readings })[0].rows).toEqual([{ id: 'w', type: 'weight', at: '2026-12-03T05:00:00Z', date: '2026-12-03', value: 72.5 }]);
  });

  it('keeps this month and the 12 before it', () => {
    const notes = ['2025-11-30', '2025-12-01', '2026-12-04'].map((date) => ({ date, mood: 3, symptoms: [], text: '' }));
    expect(build(['mood'], { notes }).map((d) => d.month)).toEqual(['2025-12', '2026-12']);
  });
});
