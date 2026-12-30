import type { FeatureFlags } from './features';
import type { CheckType, MeasureType, Reading, ReadingType } from './types';

// Measurements: single numbers typed in now and then, like weight or temperature. They are
// saved as readings, next to blood sugar and blood pressure, but have no reminder of their own.
//
// `Reading.value` is always in the unit named by `unit.metric` below (kg, cm, °C...), whatever
// the person types in, so anything that reads the saved data needs no settings to understand it.
//
// Numbers come from public guidance (checked 2026-12-25):
// - Blood oxygen, NHS England self-monitoring diary: 95 to 100% is ideal; 93 or 94%, retake it
//   and get advice the same day; 92% or less, retake it at once and get emergency help.
// - Temperature, Mayo Clinic: 38 °C (100.4 °F) or more is a fever. Cleveland Clinic and CDC:
//   below 35 °C (95 °F) is hypothermia, an emergency.
// - Resting pulse 60 to 100 and 12 to 18 breaths a minute, Cleveland Clinic, for adults.
// Weight, body fat, waist and peak flow have no level: what's right depends on the person.

export type BodyUnits = 'metric' | 'us';
export type MeasureTone = 'good' | 'warn' | 'bad';

interface Unit {
  label: string;
  /** Decimals shown and typed. */
  decimals: number;
  fromMetric: (v: number) => number;
  toMetric: (v: number) => number;
}

const same = (label: string, decimals = 0): Unit => ({ label, decimals, fromMetric: (v) => v, toMetric: (v) => v });
const times = (label: string, per: number): Unit => ({ label, decimals: 1, fromMetric: (v) => v * per, toMetric: (v) => v / per });
const FAHRENHEIT: Unit = { label: '°F', decimals: 1, fromMetric: (v) => (v * 9) / 5 + 32, toMetric: (v) => ((v - 32) * 5) / 9 };

export interface MeasureInfo {
  type: MeasureType;
  label: string;
  /** Ionicons name. */
  icon: string;
  color: 'primary' | 'good' | 'bad' | 'warn' | 'ice' | 'flame';
  unit: { metric: Unit; us: Unit };
  /** Believable values, in the metric unit. */
  min: number;
  max: number;
  /** Example to show in the empty field, in the metric unit. */
  example: number;
  /** One line for the "Add a card" list. */
  hint: string;
  /** How to measure it well. */
  tip: string;
  /** What the numbers mean, under the averages. */
  guide: string;
  /** The change over the period is worth showing. */
  showChange: boolean;
}

const OWN_TARGET = 'Your doctor may give you a different range.';

export const MEASURES: MeasureInfo[] = [
  {
    type: 'weight',
    label: 'Weight',
    icon: 'scale',
    color: 'primary',
    unit: { metric: same('kg', 1), us: times('lb', 2.2046226218) },
    min: 2,
    max: 400,
    example: 72.5,
    hint: 'What the scale says',
    tip: 'Weigh yourself at the same time of day, on the same scale, in similar clothes.',
    guide: 'Weight moves up and down by a kilo or two (2 to 4 lb) from day to day. The average says more than any one reading.',
    showChange: true,
  },
  {
    type: 'bodyFat',
    label: 'Body fat',
    icon: 'body',
    color: 'warn',
    unit: { metric: same('%', 1), us: same('%', 1) },
    min: 2,
    max: 75,
    example: 24.5,
    hint: 'From a smart scale or a watch',
    tip: 'Home scales and watches estimate this. Use the same one at the same time of day.',
    guide: 'Home devices only estimate body fat, so look at the direction over weeks.',
    showChange: true,
  },
  {
    type: 'waist',
    label: 'Waist',
    icon: 'resize',
    color: 'flame',
    unit: { metric: same('cm', 1), us: times('in', 1 / 2.54) },
    min: 30,
    max: 250,
    example: 86,
    hint: 'Measured with a tape',
    tip: 'Breathe out, then measure around your middle at the same spot each time, without pulling the tape tight.',
    guide: 'Measure at the same spot each time, so the change is real.',
    showChange: true,
  },
  {
    type: 'temperature',
    label: 'Temperature',
    icon: 'thermometer',
    color: 'bad',
    unit: { metric: same('°C', 1), us: FAHRENHEIT },
    min: 30,
    max: 45,
    example: 36.8,
    hint: 'Body temperature, for a fever',
    tip: 'Wait 15 minutes after eating, drinking or exercise if you measure in the mouth.',
    guide: '38 °C (100.4 °F) or more is usually called a fever.',
    showChange: false,
  },
  {
    type: 'oxygen',
    label: 'Blood oxygen',
    icon: 'water-outline',
    color: 'ice',
    unit: { metric: same('%'), us: same('%') },
    min: 50,
    max: 100,
    example: 97,
    hint: 'SpO2, from a finger clip or a watch',
    tip: 'Sit still for 5 minutes with warm hands and no nail polish, and wait for the number to settle.',
    guide: `95 to 100% is usual for most people. It can be lower with a long-term lung condition. ${OWN_TARGET}`,
    showChange: false,
  },
  {
    type: 'pulse',
    label: 'Pulse',
    icon: 'heart-circle',
    color: 'bad',
    unit: { metric: same('bpm'), us: same('bpm') },
    min: 25,
    max: 250,
    example: 68,
    hint: 'Resting pulse you measured yourself',
    tip: 'Sit quietly for 5 minutes first.',
    guide: `60 to 100 is usual for adults at rest. Fit people and some heart medicines often go lower. ${OWN_TARGET}`,
    showChange: false,
  },
  {
    type: 'breathing',
    label: 'Breathing rate',
    icon: 'cloudy',
    color: 'good',
    unit: { metric: same('breaths/min'), us: same('breaths/min') },
    min: 4,
    max: 80,
    example: 15,
    hint: 'Breaths a minute at rest',
    tip: 'At rest, count each rise of the chest for a full minute.',
    guide: `12 to 18 breaths a minute is usual for adults at rest. ${OWN_TARGET}`,
    showChange: false,
  },
  {
    type: 'peakFlow',
    label: 'Peak flow',
    icon: 'trending-up',
    color: 'good',
    unit: { metric: same('L/min'), us: same('L/min') },
    min: 30,
    max: 900,
    example: 450,
    hint: 'For asthma, from a peak flow meter',
    tip: 'Standing or sitting up, blow three times and log the highest.',
    guide: 'Compare it with your own best, and follow your asthma plan if it drops.',
    showChange: false,
  },
];

export function isMeasure(type: string | null | undefined): type is MeasureType {
  return MEASURES.some((m) => m.type === type);
}

export const measureInfo = (type: MeasureType): MeasureInfo => MEASURES.find((m) => m.type === type)!;

export const measureUnit = (type: MeasureType, units: BodyUnits): string => measureInfo(type).unit[units].label;

/** "72.5", without the unit. */
export function formatMeasure(type: MeasureType, value: number, units: BodyUnits): string {
  const u = measureInfo(type).unit[units];
  return u.fromMetric(value).toFixed(u.decimals);
}

/** "72.5 kg" or "97%". */
export function formatMeasureUnit(type: MeasureType, value: number, units: BodyUnits): string {
  const unit = measureUnit(type, units);
  return `${formatMeasure(type, value, units)}${unit === '%' ? '' : ' '}${unit}`;
}

/** A typed value, in the metric unit, or null when it isn't believable. Kept to 2 decimals so pounds and inches come back as typed. */
export function parseMeasure(type: MeasureType, text: string, units: BodyUnits): number | null {
  const n = Number(text.trim().replace(',', '.'));
  if (!text.trim() || !Number.isFinite(n)) return null;
  const info = measureInfo(type);
  const u = info.unit[units];
  if (u.decimals === 0 && !Number.isInteger(n)) return null;
  const v = Math.round(u.toMetric(n) * 100) / 100;
  return v >= info.min && v <= info.max ? v : null;
}

/** What a value means, for the kinds where general guidance exists. */
export function measureLevel(type: MeasureType, value: number): { label: string; tone: MeasureTone } | null {
  switch (type) {
    case 'temperature':
      if (value < 35) return { label: 'Very low', tone: 'bad' };
      // 100.4 °F and 38.0 °C are the same line; compared as shown, so neither unit misses it.
      return Math.round(value * 10) / 10 >= 38 ? { label: 'Fever', tone: 'warn' } : { label: 'No fever', tone: 'good' };
    case 'oxygen':
      if (value <= 92) return { label: 'Low', tone: 'bad' };
      return value < 95 ? { label: 'A little low', tone: 'warn' } : { label: 'Usual range', tone: 'good' };
    case 'pulse':
      return usual(value, 60, 100);
    case 'breathing':
      return usual(value, 12, 18);
    default:
      return null;
  }
}

function usual(v: number, low: number, high: number): { label: string; tone: MeasureTone } {
  if (v < low) return { label: 'Below usual', tone: 'warn' };
  return v > high ? { label: 'Above usual', tone: 'warn' } : { label: 'Usual range', tone: 'good' };
}

export interface MeasureStats {
  count: number;
  average: number | null;
  latest: number | null;
  min: number | null;
  max: number | null;
  /** From the first reading to the latest, with two or more. */
  change: number | null;
}

/** `readings` oldest first, as the database gives them. */
export function measureStats(type: MeasureType, readings: Reading[]): MeasureStats {
  const xs = readings.filter((r) => r.type === type && r.value != null).map((r) => r.value!);
  if (!xs.length) return { count: 0, average: null, latest: null, min: null, max: null, change: null };
  const latest = xs[xs.length - 1];
  return {
    count: xs.length,
    average: xs.reduce((a, b) => a + b, 0) / xs.length,
    latest,
    min: Math.min(...xs),
    max: Math.max(...xs),
    change: xs.length > 1 ? latest - xs[0] : null,
  };
}

/** "+1.2 kg", "-0.8 kg" or "0.0 kg". Only for units that share a zero with the metric one (not temperature). */
export function formatChange(type: MeasureType, change: number, units: BodyUnits): string {
  const u = measureInfo(type).unit[units];
  const text = Math.abs(u.fromMetric(change)).toFixed(u.decimals);
  const sign = Number(text) === 0 ? '' : change > 0 ? '+' : '-';
  return `${sign}${text}${u.label === '%' ? '' : ' '}${u.label}`;
}

const CHECK_TYPES: { type: CheckType; feature: 'sugarChecks' | 'bpChecks'; label: string }[] = [
  { type: 'sugar', feature: 'sugarChecks', label: 'Blood sugar' },
  { type: 'bp', feature: 'bpChecks', label: 'Blood pressure' },
];

export function isReadingType(type: string | null | undefined): type is ReadingType {
  return CHECK_TYPES.some((k) => k.type === type) || isMeasure(type);
}

export function readingTypeLabel(type: ReadingType): string {
  return isMeasure(type) ? measureInfo(type).label : CHECK_TYPES.find((k) => k.type === type)!.label;
}

/** The kinds of reading someone can log, from the features they have on. */
export function readingTypesOn(features: Pick<FeatureFlags, 'sugarChecks' | 'bpChecks' | 'measurements'>): ReadingType[] {
  return [...CHECK_TYPES.filter((k) => features[k.feature]).map((k) => k.type), ...(features.measurements ? MEASURES.map((m) => m.type) : [])];
}
