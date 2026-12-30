import { describe, expect, it } from 'vitest';
import { adviceFor, formatReading, readingLevelLabel, readingTone } from '../checks';
import { chartFloor, cleanDashboard, coverageText, DEFAULT_DASHBOARD, formatStat, metricPoints, metricUnit, summarize, type DashboardData } from '../dashboard';
import { DEFAULT_FEATURES } from '../features';
import { formatChange, formatMeasure, formatMeasureUnit, isMeasure, MEASURES, measureLevel, measureStats, parseMeasure, readingTypesOn } from '../measures';
import { buildReport, reportHtml } from '../report';
import type { MeasureType, Reading } from '../types';

const reading = (type: MeasureType, value: number, date = '2026-12-20', at = `${date}T07:00:00Z`): Reading => ({ id: `${type}${at}`, type, at, date, value });

describe('typing a measurement', () => {
  it('saves metric values whatever unit is typed', () => {
    expect(parseMeasure('weight', '72.5', 'metric')).toBe(72.5);
    expect(parseMeasure('weight', '72,5', 'metric')).toBe(72.5);
    expect(parseMeasure('weight', '160', 'us')).toBeCloseTo(72.57, 2);
    expect(parseMeasure('waist', '34', 'us')).toBeCloseTo(86.36, 2);
    expect(parseMeasure('temperature', '100.4', 'us')).toBe(38);
  });

  it('shows pounds, inches and Fahrenheit exactly as typed', () => {
    for (const [type, from, to] of [['weight', 50, 400], ['waist', 20, 60], ['temperature', 90, 110]] as const) {
      for (let t = from * 10; t <= to * 10; t++) {
        const typed = (t / 10).toFixed(1);
        expect(formatMeasure(type, parseMeasure(type, typed, 'us')!, 'us')).toBe(typed);
      }
    }
  });

  it('turns away numbers that make no sense', () => {
    for (const bad of ['', ' ', 'abc', '-5', '0', '5000']) expect(parseMeasure('weight', bad, 'metric')).toBeNull();
    expect(parseMeasure('temperature', '98.6', 'metric')).toBeNull();
    expect(parseMeasure('temperature', '37', 'us')).toBeNull();
    expect(parseMeasure('oxygen', '101', 'metric')).toBeNull();
    expect(parseMeasure('pulse', '70.5', 'metric')).toBeNull();
  });

  it('has a believable example for every kind, in both units', () => {
    for (const m of MEASURES) for (const u of ['metric', 'us'] as const) expect(parseMeasure(m.type, formatMeasure(m.type, m.example, u), u)).not.toBeNull();
  });
});

describe('levels and advice', () => {
  it('follows the guidance at the edges', () => {
    expect(measureLevel('oxygen', 92)?.tone).toBe('bad');
    expect(measureLevel('oxygen', 93)?.tone).toBe('warn');
    expect(measureLevel('oxygen', 95)?.tone).toBe('good');
    expect(measureLevel('temperature', 34.9)?.tone).toBe('bad');
    expect(measureLevel('temperature', 35)?.label).toBe('No fever');
    expect(measureLevel('temperature', parseMeasure('temperature', '100.3', 'us')!)?.label).toBe('No fever');
    expect(measureLevel('temperature', parseMeasure('temperature', '100.4', 'us')!)?.label).toBe('Fever');
    expect(measureLevel('pulse', 60)?.tone).toBe('good');
    expect(measureLevel('pulse', 101)?.label).toBe('Above usual');
    expect(measureLevel('breathing', 11)?.label).toBe('Below usual');
  });

  it('never judges weight, body fat, waist or peak flow', () => {
    for (const t of ['weight', 'bodyFat', 'waist', 'peakFlow'] as const) {
      expect(measureLevel(t, 50)).toBeNull();
      expect(readingLevelLabel(reading(t, 50))).toBe('');
      expect(readingTone(reading(t, 50))).toBe('good');
    }
  });

  it('says what to do only when it is urgent', () => {
    expect(adviceFor(reading('oxygen', 91))?.title).toMatch(/oxygen is low/);
    expect(adviceFor(reading('temperature', 34))?.title).toMatch(/very low/);
    expect(adviceFor(reading('oxygen', 94))).toBeNull();
    expect(adviceFor(reading('temperature', 38.5))).toBeNull();
    expect(adviceFor(reading('weight', 30))).toBeNull();
  });
});

describe('showing measurements', () => {
  const xs = [reading('weight', 82, '2026-12-18'), reading('oxygen', 97, '2026-12-18'), reading('weight', 81, '2026-12-19'), reading('weight', 80.5, '2026-12-20')];

  it('formats with the unit', () => {
    expect(formatReading(xs[0], 'mgdl')).toBe('82.0 kg');
    expect(formatReading(xs[0], 'mgdl', 'us')).toBe('180.8 lb');
    expect(formatMeasureUnit('oxygen', 97, 'metric')).toBe('97%');
    expect(formatReading({ type: 'weight' }, 'mgdl')).toBe('');
  });

  it('works out the averages and the change', () => {
    const st = measureStats('weight', xs);
    expect(st).toMatchObject({ count: 3, latest: 80.5, min: 80.5, max: 82, change: -1.5 });
    expect(st.average).toBeCloseTo(81.17, 2);
    expect(formatChange('weight', st.change!, 'metric')).toBe('-1.5 kg');
    expect(formatChange('weight', 1, 'us')).toBe('+2.2 lb');
    expect(formatChange('weight', -0.01, 'metric')).toBe('0.0 kg');
    expect(measureStats('weight', [xs[0]]).change).toBeNull();
    expect(measureStats('waist', xs).count).toBe(0);
  });

  it('feeds the Health tab cards, latest last', () => {
    const data: DashboardData = { health: [], summaries: [], notes: [], cpap: [], readings: [reading('weight', 81, '2026-12-20', '2026-12-20T18:00:00Z'), reading('weight', 80, '2026-12-20', '2026-12-20T06:00:00Z'), ...xs.slice(0, 2)] };
    const pts = metricPoints('weight', data, '2026-12-14', '2026-12-20');
    expect(pts.map((p) => p.value)).toEqual([82, 80, 81]);
    expect(coverageText('weight', pts, '2026-12-14', '2026-12-20')).toBe('3 readings');
    expect(formatStat('weight', summarize('weight', pts, 'range'), 'range')).toBe('80.0 to 82.0');
    expect(formatStat('weight', summarize('weight', pts, 'avg'), 'avg', { bodyUnits: 'us' })).toBe('178.6');
    expect(metricUnit('weight', { bodyUnits: 'us' })).toBe('lb');
  });

  it('starts bars just under the lowest value, and other cards at zero', () => {
    const s = [{ value: 82 }, { value: null }, { value: 80 }];
    expect(chartFloor('weight', s)).toBe(79);
    expect(chartFloor('steps', s)).toBe(0);
    expect(chartFloor('weight', [{ value: null }])).toBe(0);
    expect(chartFloor('oxygen', [{ value: 98 }])).toBeLessThan(98);
  });

  it('leaves their cards out of a new Health tab, and keeps them once added', () => {
    expect(DEFAULT_DASHBOARD.cards.some(isMeasure)).toBe(false);
    expect(cleanDashboard({ cards: ['steps', 'weight'] }).cards).toEqual(['steps', 'weight']);
  });

  it('lists only the kinds whose feature is on', () => {
    expect(readingTypesOn(DEFAULT_FEATURES)).toEqual([]);
    expect(readingTypesOn({ ...DEFAULT_FEATURES, bpChecks: true })).toEqual(['bp']);
    expect(readingTypesOn({ ...DEFAULT_FEATURES, measurements: true })).toEqual(MEASURES.map((m) => m.type));
  });

  it('puts them in the doctor report in the chosen unit', () => {
    const report = buildReport({ meds: [], logs: [], notes: [], from: '2026-12-14', to: '2026-12-20', now: new Date('2026-12-20T12:00:00Z'), windowMinutes: 60 });
    const opts = { generatedAt: new Date('2026-12-20T12:00:00Z'), windowMinutes: 60, readings: xs };
    const html = reportHtml(report, opts);
    expect(html).toContain('<h3>Weight</h3>');
    expect(html).toContain('3 readings, average 81.2 kg, lowest 80.5 kg, highest 82.0 kg, latest 80.5 kg.');
    expect(html).toContain('<h3>Blood oxygen</h3>');
    expect(html).toContain('1 reading, average 97%');
    expect(html).not.toContain('Blood pressure');
    expect(reportHtml(report, { ...opts, bodyUnits: 'us' })).toContain('180.8 lb');
  });
});
