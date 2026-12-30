import { toDateKey, addDays, eachDay, type DateKey } from './dates';
import { trackedFrom } from './progress';
import { describeSchedule, dosesOn, indexLogs, punctuality } from './schedule';
import { isCheck, isMachine, isSupplement, type DayNote, type DoseLog, type MachineNight, type Medication, type Reading } from './types';

/**
 * What the API can hand out. The person picks from these, and only what is picked leaves
 * the phone. The names are part of the API and of the server's collections: never rename one.
 */
export type ApiScope = 'medicines' | 'doses' | 'readings' | 'mood' | 'nights';

export const API_SCOPES: { scope: ApiScope; label: string; hint: string }[] = [
  { scope: 'medicines', label: 'Medicines', hint: 'Names, strengths, schedules and stock of what you take now.' },
  { scope: 'doses', label: 'Doses', hint: 'Each dose with the medicine name, and when you took, skipped or missed it.' },
  { scope: 'readings', label: 'Readings', hint: 'Blood sugar, blood pressure, weight and other readings you log.' },
  { scope: 'mood', label: 'Mood and symptoms', hint: 'Without the words you write.' },
  { scope: 'nights', label: 'CPAP and machine nights', hint: 'Hours, events per hour and mask fit.' },
];

/** One month of one kind of data. Medicines are a single list, with an empty month. */
export interface PublishedDoc {
  scope: ApiScope;
  month: string;
  rows: Record<string, unknown>[];
}

/** This month and the 12 before it. Older months are taken off the server again. */
export function publishedFrom(today: DateKey): DateKey {
  return `${Number(today.slice(0, 4)) - 1}${today.slice(4, 7)}-01`;
}

/** Leaves out empty fields, so programs only see what was filled in. */
function row(o: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== ''));
}

const kindOf = (m: Medication) => (isSupplement(m) ? 'supplement' : 'medicine');

function doseRows(meds: Medication[], logs: DoseLog[], from: DateKey, today: DateKey, windowMinutes: number) {
  // Machines and checks have their own data, so their check-ins aren't doses here.
  const byId = new Map(meds.filter((m) => !isMachine(m) && !isCheck(m)).map((m) => [m.id, m]));
  const named = (m: Medication) => ({ medicine_id: m.id, medicine: m.name, strength: m.strength, kind: kindOf(m) });
  const out: Record<string, unknown>[] = [];
  const logsByDay = new Map<string, DoseLog[]>();
  for (const l of logs) {
    const m = byId.get(l.medId);
    if (!m || l.date < from || l.date > today) continue;
    const asNeeded = l.slot.includes('|prn-');
    const taken = l.status === 'taken';
    out.push(
      row({
        date: l.date,
        time: asNeeded ? null : l.time,
        ...named(m),
        status: l.status,
        as_needed: asNeeded || null,
        taken_at: taken ? l.at : null,
        timing: taken && !asNeeded ? { onTime: 'on_time', early: 'early', late: 'late' }[punctuality(l, new Date(l.at), windowMinutes)] : null,
        amount: taken ? (l.amount ?? m.amount) : null,
      }),
    );
    if (!asNeeded) {
      const k = `${l.date}|${l.medId}`;
      logsByDay.set(k, [...(logsByDay.get(k) ?? []), l]);
    }
  }
  // Doses on finished days that were never answered. Today's may still be.
  const tracked = [...byId.values()];
  for (const date of eachDay(from, addDays(today, -1))) {
    const due = dosesOn(
      tracked.filter((m) => trackedFrom(m) <= date),
      date,
    );
    for (const id of new Set(due.map((d) => d.medId))) {
      const dayLogs = indexLogs(logsByDay.get(`${date}|${id}`) ?? []);
      const doses = due.filter((d) => d.medId === id);
      const open = doses.filter((d) => !dayLogs.has(d.slot));
      // A log at a time the schedule no longer has answers one of the open doses.
      const moved = dayLogs.size - (doses.length - open.length);
      for (const d of open.slice(Math.max(0, moved))) out.push(row({ date, time: d.time, ...named(byId.get(id)!), status: 'unanswered' }));
    }
  }
  const key = (r: Record<string, unknown>) => `${r.date} ${r.time ?? '99'} ${r.taken_at ?? ''} ${r.medicine_id}`;
  return out.sort((a, b) => (key(a) < key(b) ? -1 : 1));
}

export interface PublishInput {
  scopes: ApiScope[];
  meds: Medication[];
  logs: DoseLog[];
  readings: Reading[];
  notes: DayNote[];
  nights: MachineNight[];
  now: Date;
  windowMinutes: number;
}

/** Everything that should be on the server, for the picked scopes only. Free-text notes are never included. */
export function buildPublished(i: PublishInput): PublishedDoc[] {
  const today = toDateKey(i.now);
  const from = publishedFrom(today);
  const inRange = (r: { date: DateKey }) => r.date >= from && r.date <= today;
  const byDate = <T extends { date: DateKey }>(l: T[]) => l.filter(inRange).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const docs: PublishedDoc[] = [];
  const monthly = (scope: ApiScope, rows: Record<string, unknown>[]) => {
    const months = new Map<string, Record<string, unknown>[]>();
    for (const r of rows) {
      const m = String(r.date).slice(0, 7);
      months.set(m, [...(months.get(m) ?? []), r]);
    }
    for (const [month, list] of months) docs.push({ scope, month, rows: list });
  };
  for (const { scope } of API_SCOPES.filter((s) => i.scopes.includes(s.scope))) {
    if (scope === 'medicines') {
      const rows = i.meds
        .filter((m) => !m.archived && !isMachine(m) && !isCheck(m))
        .map((m) =>
          row({
            id: m.id,
            name: m.name,
            generic: m.generic,
            strength: m.strength,
            form: m.form === 'pill' ? 'tablet' : m.form,
            kind: kindOf(m),
            amount: m.amount,
            schedule: describeSchedule(m.schedule),
            times: m.schedule.times,
            start_date: m.schedule.startDate,
            end_date: m.schedule.endDate,
            stock: m.stock,
          }),
        );
      docs.push({ scope, month: '', rows });
    } else if (scope === 'doses') {
      monthly(scope, doseRows(i.meds, i.logs, from, today, i.windowMinutes));
    } else if (scope === 'readings') {
      monthly(
        scope,
        [...i.readings]
          .filter(inRange)
          .sort((a, b) => (a.at < b.at ? -1 : 1))
          .map(({ medId: _m, slot: _s, note: _n, ...r }) => row({ ...r })),
      );
    } else if (scope === 'mood') {
      monthly(
        scope,
        byDate(i.notes)
          .filter((n) => n.mood != null || n.symptoms.length > 0)
          .map((n) => row({ date: n.date, mood: n.mood, symptoms: n.symptoms })),
      );
    } else {
      const names = new Map(i.meds.map((m) => [m.id, m.name]));
      monthly(
        scope,
        byDate(i.nights).map((n) =>
          row({ date: n.date, machine_id: n.medId, machine: names.get(n.medId), hours: n.hours, start: n.start, end: n.end, ahi: n.ahi, mask: n.mask }),
        ),
      );
    }
  }
  return docs;
}
