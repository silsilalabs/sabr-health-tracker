export const SHOTS_VERSION = '0.22.0';

export interface ScreenshotItem {
  readonly name: string;
  readonly caption: string;
  readonly alt: string;
}

export const HERO_SHOT: ScreenshotItem = {
  name: 'home',
  caption: 'Home',
  alt: "Sabr Home with separate rings for doses taken and taken on time, plus today's health checks",
};

export interface FeatureEntry {
  readonly kind: 'shot' | 'notification';
  readonly heading: string;
  readonly body: string;
  readonly flip?: boolean;
  readonly shot?: ScreenshotItem;
}

export const FEATURES: readonly FeatureEntry[] = [
  {
    kind: 'shot',
    heading: 'Schedules that fit real life',
    body: 'Every day, chosen weekdays, every few days or weeks, on and off cycles like 21 on and 7 off, monthly, or only when needed. A medicine can be due several times a day, with start and end dates, and you can pause one when your doctor says to stop for a week.',
    shot: {
      name: 'medicine-edit',
      caption: 'Edit medicine',
      alt: 'Edit medicine screen with dose, strength and amount',
    },
  },
  {
    kind: 'notification',
    flip: true,
    heading: 'Answer the reminder without opening the app',
    body: "Every reminder has Taken, Snooze and Skip buttons. Reminders are delivered like an alarm clock, so battery saver can't hold them back, and they can repeat until you answer.",
  },
  {
    kind: 'shot',
    heading: 'Adjustments for Ramadan, travel, and busy weeks',
    body: "Different times on office days and at the weekend, a busy week moved later, home time kept while you travel. Ramadan mode moves doses to suhoor and iftar, using times you set or your city's prayer times, worked out on the phone.",
    shot: {
      name: 'schedule-adjustments',
      caption: 'Schedule adjustments',
      alt: 'Ramadan, travel and temporary schedule changes in Sabr',
    },
  },
  {
    kind: 'shot',
    flip: true,
    heading: 'A clear answer to "did I take it?"',
    body: "Home lists what's due and what's done. The History calendar colours every day, and you can tap any day to see or fix what was logged. Skip a future dose on purpose, for a blood test or a doctor's instruction, and it won't count against you.",
    shot: {
      name: 'history',
      caption: 'History',
      alt: 'History calendar with daily dose status and a list of what was logged',
    },
  },
  {
    kind: 'shot',
    heading: 'Streaks that are fair',
    body: 'A dose taken late still counts. Only a dose never taken that day breaks the streak, freezes cover the odd bad day, and if you lose one anyway, three good days bring it back. The Insights tab puts your streak, consistency score and on-time doses in one place.',
    shot: {
      name: 'insights',
      caption: 'Insights',
      alt: 'Insights showing the current streak, consistency, and doses taken on time',
    },
  },
  {
    kind: 'shot',
    flip: true,
    heading: 'Doses that match the box',
    body: 'Strength and amount are kept apart, so 500 mg, 3 tablets reads the way the pharmacist wrote it. Half tablets and ml work too. Stock is counted as you take it, and you get a refill alert with roughly how many days are left.',
    shot: {
      name: 'medicine',
      caption: 'Medicine',
      alt: 'Medicine tab showing active medicines, schedules and stock indicators',
    },
  },
  {
    kind: 'shot',
    heading: 'Health at a glance',
    body: 'The Health tab brings medicine consistency and the readings you choose to track, such as blood pressure, sleep or mood, into one place.',
    shot: {
      name: 'health',
      caption: 'Health',
      alt: 'Health tab with medicine, steps, sleep, readings and mood cards',
    },
  },
  {
    kind: 'shot',
    flip: true,
    heading: "A look back at how it's going",
    body: 'A page for each month and year: doses taken, days on time, the longest run, the hardest time of day. Patterns lines up your mood and symptom notes with missed doses. All of it is worked out on the phone.',
    shot: {
      name: 'month-review',
      caption: 'Month in review',
      alt: 'Month in review with doses taken, on-time rate and full days',
    },
  },
  {
    kind: 'shot',
    heading: 'A report for your doctor',
    body: 'A PDF for any period with what was taken, late or missed, day by day, with your mood and symptom notes alongside. Print it or send it before an appointment.',
    shot: {
      name: 'doctor-report',
      caption: 'Doctor report',
      alt: 'Doctor report with a selectable date range and dose totals',
    },
  },
];

export function shotUrl(name: string): string {
  return `/shots/${SHOTS_VERSION}/${name}.webp`;
}
