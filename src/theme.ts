import { createContext, useContext, useMemo } from 'react';
import { StyleSheet } from 'react-native';

export interface Palette {
  dark: boolean;
  bg: string;
  card: string;
  /** Slightly raised surface inside a card (inputs, tags). */
  sunken: string;
  text: string;
  muted: string;
  faint: string;
  border: string;
  /** Essential control boundary (inputs, chips, outlined buttons): >= 3:1 contrast. */
  controlBorder: string;
  primary: string;
  primarySoft: string;
  onPrimary: string;
  onSecondary: string;
  amber: string;
  good: string;
  goodSoft: string;
  warn: string;
  warnSoft: string;
  bad: string;
  badSoft: string;
  info: string;
  infoSoft: string;
  /** Accessible text/icon colour placed on filled status badges (good, warn, bad, ice, flame). */
  onStatus: string;
  flame: string;
  ice: string;
  /** The Today card behind the rings. */
  hero: string;
  /** Today's three rings: doses, on time, this week. */
  rings: [string, string, string];
  shadow: string;
  tabBar: string;
}

export const light: Palette = {
  dark: false,
  bg: '#FBF7F1',
  card: '#FFFFFF',
  sunken: '#CBECE3',
  text: '#251C28',
  muted: '#5D5261',
  faint: '#B9B7CC',
  border: '#DED6DF',
  controlBorder: '#88788A',
  primary: '#07564D',
  primarySoft: '#CBECE3',
  onPrimary: '#FDF8F0',
  onSecondary: '#082F2A',
  amber: '#F2B843',
  good: '#1B623D',
  goodSoft: '#E4F4E8',
  warn: '#79500D',
  warnSoft: '#FFF0CB',
  bad: '#9D332E',
  badSoft: '#FBE4DF',
  info: '#325A91',
  infoSoft: '#EAF2FF',
  onStatus: '#FDF8F0',
  flame: '#B84A14',
  ice: '#325A91',
  hero: '#07564D',
  rings: ['#FFFFFF', '#B8F5D9', '#F2B843'],
  shadow: '#073D36',
  tabBar: '#FFFFFF',
};

export const dark: Palette = {
  dark: true,
  bg: '#17131A',
  card: '#211B24',
  sunken: '#193C36',
  text: '#F7EFF8',
  muted: '#BFB3C2',
  faint: '#4E4E5A',
  border: '#3B303D',
  controlBorder: '#897C8D',
  primary: '#80D9C5',
  primarySoft: '#193C36',
  onPrimary: '#062D27',
  onSecondary: '#CFF4E9',
  amber: '#F2B843',
  good: '#A9E0B9',
  goodSoft: '#163625',
  warn: '#F8CD74',
  warnSoft: '#392D16',
  bad: '#FFB4AC',
  badSoft: '#451D21',
  info: '#BAD4FC',
  infoSoft: '#192D45',
  onStatus: '#17131A',
  flame: '#FF8A50',
  ice: '#BAD4FC',
  hero: '#073D36',
  rings: ['#FFFFFF', '#9DF0CB', '#F2B843'],
  shadow: '#000000',
  tabBar: '#211B24',
};

/** Dark mode on pure black, for OLED screens. */
export const black: Palette = {
  ...dark,
  bg: '#000000',
  card: '#0E0E11',
  sunken: '#18181D',
  border: '#1F1F25',
  tabBar: '#0E0E11',
};

export const ThemeContext = createContext<Palette>(light);

export function useTheme(): Palette {
  return useContext(ThemeContext);
}

/** Builds a themed StyleSheet once per palette; use the returned hook inside components. */
type Styles = Parameters<typeof StyleSheet.create>[0];

export function makeStyles<T extends Styles>(fn: (c: Palette) => T & Styles): () => Readonly<T> {
  const cache = new Map<Palette, Readonly<T>>();
  return function useStyles() {
    const c = useTheme();
    return useMemo(() => {
      let s = cache.get(c);
      if (!s) {
        s = StyleSheet.create(fn(c));
        cache.set(c, s);
      }
      return s as Readonly<T>;
    }, [c]);
  };
}

export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 24, 6: 32 } as const;

export const radius = { card: 16, button: 12, input: 12, chip: 12, tile: 16, sheet: 24 } as const;

export const TOUCH_TARGET = 48;

export const type = {
  display: { fontSize: 32, lineHeight: 36 },
  title: { fontSize: 24, lineHeight: 30 },
  section: { fontSize: 18, lineHeight: 24 },
  body: { fontSize: 16, lineHeight: 24 },
  label: { fontSize: 14, lineHeight: 20 },
} as const;

export const TABULAR = { fontVariant: ['tabular-nums'] as ['tabular-nums'] };

export const FONT = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  extrabold: 'Inter_800ExtraBold',
  black: 'Inter_900Black',
};

export const MED_COLORS = ['#07564D', '#1B623D', '#B84A14', '#9D332E', '#325A91', '#79500D', '#0D7A6E', '#5D5261'];

