import { createContext, useContext, useMemo } from 'react';
import { StyleSheet } from 'react-native';
import {
  getNativePalette,
  radius as sharedRadius,
  shadows as sharedShadows,
  TABULAR as sharedTabular,
  type NativeShadows,
  space as sharedSpace,
  TOUCH_TARGET as sharedTouchTarget,
  type as sharedType,
} from '@silsilalabs/tokens/native';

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
  /** Filled destructive buttons, and the text on them. */
  dangerSolid: string;
  onDanger: string;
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
  /** The library's raised-surface shadows (iOS shadow props plus Android elevation). */
  shadows: NativeShadows;
  /** Dimmed backdrop behind sheets and popups. */
  scrim: string;
  tabBar: string;
}

const sabrLight = getNativePalette('sabr', 'light');
const sabrDark = getNativePalette('sabr', 'dark');
const sabrBlack = getNativePalette('sabr', 'black');

export const light: Palette = {
  dark: sabrLight.dark,
  bg: sabrLight.bg,
  card: sabrLight.card,
  sunken: sabrLight.primarySoft,
  text: sabrLight.text,
  muted: sabrLight.muted,
  faint: sabrLight.faint,
  border: sabrLight.border,
  controlBorder: sabrLight.controlBorder,
  primary: sabrLight.primary,
  primarySoft: sabrLight.primarySoft,
  onPrimary: sabrLight.onPrimary,
  onSecondary: sabrLight.onSecondary,
  amber: sabrLight.highlight,
  good: sabrLight.good,
  goodSoft: sabrLight.goodSoft,
  warn: sabrLight.warn,
  warnSoft: sabrLight.warnSoft,
  bad: sabrLight.bad,
  badSoft: sabrLight.badSoft,
  dangerSolid: sabrLight.dangerSolid,
  onDanger: sabrLight.onDanger,
  info: sabrLight.info,
  infoSoft: sabrLight.infoSoft,
  onStatus: sabrLight.onStatus,
  flame: '#B84A14',
  ice: sabrLight.info,
  hero: sabrLight.primary,
  rings: ['#FFFFFF', '#B8F5D9', sabrLight.highlight],
  shadow: sabrLight.shadow,
  shadows: sharedShadows.light,
  scrim: sabrLight.scrim,
  tabBar: sabrLight.tabBar,
};

export const dark: Palette = {
  dark: sabrDark.dark,
  bg: sabrDark.bg,
  card: sabrDark.card,
  sunken: sabrDark.primarySoft,
  text: sabrDark.text,
  muted: sabrDark.muted,
  faint: sabrDark.faint,
  border: sabrDark.border,
  controlBorder: sabrDark.controlBorder,
  primary: sabrDark.primary,
  primarySoft: sabrDark.primarySoft,
  onPrimary: sabrDark.onPrimary,
  onSecondary: sabrDark.onSecondary,
  amber: sabrDark.highlight,
  good: sabrDark.good,
  goodSoft: sabrDark.goodSoft,
  warn: sabrDark.warn,
  warnSoft: sabrDark.warnSoft,
  bad: sabrDark.bad,
  badSoft: sabrDark.badSoft,
  dangerSolid: sabrDark.dangerSolid,
  onDanger: sabrDark.onDanger,
  info: sabrDark.info,
  infoSoft: sabrDark.infoSoft,
  onStatus: sabrDark.onStatus,
  flame: '#FF8A50',
  ice: sabrDark.info,
  hero: sabrDark.iconBg,
  rings: ['#FFFFFF', '#9DF0CB', sabrDark.highlight],
  shadow: sabrDark.shadow,
  shadows: sharedShadows.dark,
  scrim: sabrDark.scrim,
  tabBar: sabrDark.tabBar,
};

/** Dark mode on pure black, for OLED screens. */
export const black: Palette = {
  ...dark,
  bg: sabrBlack.bg,
  card: sabrBlack.card,
  sunken: sabrBlack.sunken,
  border: sabrBlack.border,
  scrim: sabrBlack.scrim,
  tabBar: sabrBlack.tabBar,
  shadows: sharedShadows.black,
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

export const space = {
  1: sharedSpace[1],
  2: sharedSpace[2],
  3: sharedSpace[3],
  4: sharedSpace[4],
  5: sharedSpace[5],
  6: sharedSpace[6],
} as const;

export const radius = {
  card: sharedRadius.card,
  button: sharedRadius.button,
  input: sharedRadius.input,
  chip: sharedRadius.chip,
  tile: sharedRadius.tile,
  sheet: sharedRadius.sheet,
  pill: sharedRadius.pill,
} as const;

export const TOUCH_TARGET = sharedTouchTarget;

export const type = {
  display: sharedType.display,
  title: sharedType.title,
  section: sharedType.section,
  body: sharedType.body,
  label: sharedType.label,
  caption: sharedType.caption,
} as const;

/** The same type scale under a name that reads clearly in imports. */
export const TYPE = type;

export const TABULAR = sharedTabular;

export const FONT = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  extrabold: 'Inter_800ExtraBold',
  black: 'Inter_900Black',
};

export const MED_COLORS = [
  sabrLight.primary,
  sabrLight.good,
  '#B84A14',
  sabrLight.bad,
  sabrLight.info,
  sabrLight.warn,
  '#0D7A6E',
  sabrLight.muted,
];
