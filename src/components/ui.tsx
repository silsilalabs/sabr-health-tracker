import * as Haptics from 'expo-haptics';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { FONT, makeStyles, radius, space, TOUCH_TARGET, TYPE, useTheme } from '../theme';

const FAMILY: Record<string, string> = {
  normal: FONT.regular,
  '400': FONT.regular,
  '500': FONT.medium,
  '600': FONT.semibold,
  '700': FONT.bold,
  bold: FONT.bold,
  '800': FONT.extrabold,
  '900': FONT.black,
};

// The shared components below follow @silsilalabs/ui's specs (sizes, borders, weights and
// colour roles), rebuilt for React Native and fed by the same tokens through ../theme.

/** Text in the app font. fontWeight picks the matching Inter weight. */
export function Text({ style, ...props }: TextProps) {
  const c = useTheme();
  const flat: TextStyle = StyleSheet.flatten(style) ?? {};
  const family = FAMILY[String(flat.fontWeight ?? '400')] ?? FONT.regular;
  return <RNText {...props} style={[{ color: c.text, fontFamily: family }, style, { fontWeight: undefined }]} />;
}

/** Pressable that springs down slightly when touched. */
export function PressableScale({
  children,
  style,
  scaleTo = 0.97,
  haptic,
  onPress,
  ...props
}: PressableProps & { children: ReactNode; style?: StyleProp<ViewStyle>; scaleTo?: number; haptic?: boolean }) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 40, bounciness: 8 }).start();
  const { outer, inner } = splitLayout(style);
  return (
    <Pressable
      {...props}
      style={outer}
      onPressIn={() => to(scaleTo)}
      onPressOut={() => to(1)}
      onPress={(e) => {
        if (haptic) Haptics.selectionAsync().catch(() => {});
        onPress?.(e);
      }}
    >
      <Animated.View style={[inner, { transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

// How the box sits among its siblings (flex share, width, margins, position) has to be set on
// the Pressable itself. Left on the inner animated view, `flex: 1` or `width: '48%'` does nothing,
// which squashed segmented controls and button rows down to their text width.
const OUTER_KEYS = new Set<string>([
  'flex',
  'flexGrow',
  'flexShrink',
  'flexBasis',
  'alignSelf',
  'width',
  'minWidth',
  'maxWidth',
  'margin',
  'marginTop',
  'marginBottom',
  'marginLeft',
  'marginRight',
  'marginHorizontal',
  'marginVertical',
  'marginStart',
  'marginEnd',
  'position',
  'top',
  'bottom',
  'left',
  'right',
  'zIndex',
]);

function splitLayout(style: StyleProp<ViewStyle>): { outer: ViewStyle; inner: ViewStyle } {
  const flat: ViewStyle = StyleSheet.flatten(style) ?? {};
  const outer: Record<string, unknown> = {};
  const inner: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(flat)) (OUTER_KEYS.has(k) ? outer : inner)[k] = v;
  // When the Pressable is told to grow, the visible box grows with it.
  if (outer.flex != null || outer.flexGrow != null) inner.flexGrow = 1;
  return { outer: outer as ViewStyle, inner: inner as ViewStyle };
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const s = useStyles();
  return <View style={[s.card, style]}>{children}</View>;
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  const s = useStyles();
  return (
    <View style={s.sectionRow}>
      <Text accessibilityRole="header" style={s.sectionTitle}>{children}</Text>
      {right}
    </View>
  );
}

export function Button({
  title,
  onPress,
  kind = 'primary',
  small,
  disabled,
  style,
  icon,
}: {
  title: string;
  onPress: () => void;
  /** As in @silsilalabs/ui: ghost is outlined, text is a bare link-style button. */
  kind?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'text';
  small?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  icon?: ReactNode;
}) {
  const c = useTheme();
  const s = useStyles();
  const look = {
    primary: { bg: c.primary, fg: c.onPrimary, line: c.primary },
    secondary: { bg: c.primarySoft, fg: c.onSecondary, line: withAlpha(c.primary, 0.24) },
    danger: { bg: c.dangerSolid, fg: c.onDanger, line: c.dangerSolid },
    ghost: { bg: c.card, fg: c.text, line: c.controlBorder },
    text: { bg: 'transparent', fg: c.primary, line: 'transparent' },
  }[kind];
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      disabled={disabled}
      style={[
        s.button,
        small && s.buttonSmall,
        kind === 'text' && s.buttonText_,
        { backgroundColor: look.bg, borderColor: look.line, opacity: disabled ? 0.52 : 1 },
        style,
      ]}
    >
      {icon}
      <Text style={[s.buttonText, small && s.buttonTextSmall, { color: look.fg }]}>{title}</Text>
    </PressableScale>
  );
}

export function Chip({ label, selected, onPress, color }: { label: string; selected?: boolean; onPress?: () => void; color?: string }) {
  const c = useTheme();
  const s = useStyles();
  return (
    <PressableScale
      onPress={onPress}
      haptic
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      hitSlop={{ top: 4, bottom: 4 }}
      style={[s.chip, selected && { backgroundColor: color ?? c.primary, borderColor: color ?? c.primary }]}
    >
      <Text style={[s.chipText, selected && { color: c.onPrimary }]}>{label}</Text>
    </PressableScale>
  );
}

/**
 * A dropdown: shows the chosen option with a chevron, and opens a list to pick from.
 * Each option can have a small picture on the left.
 */
export function Select<T extends string>({
  value,
  options,
  onChange,
  title,
}: {
  value: T;
  options: { value: T; label: string; icon?: ReactNode }[];
  onChange: (v: T) => void;
  title?: string;
}) {
  const c = useTheme();
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);
  return (
    <>
      <PressableScale onPress={() => setOpen(true)} style={[s.input, s.select]} accessibilityRole="button" accessibilityLabel={title}>
        {current?.icon}
        <Text style={s.selectText}>{current?.label ?? ''}</Text>
        <Ionicons name="chevron-down" size={20} color={c.muted} />
      </PressableScale>
      <Modal visible={open} transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={s.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={[s.sheet, { paddingBottom: 16 + Math.max(insets.bottom, 12) }]}>
            {title ? <Text style={s.sheetTitle}>{title}</Text> : null}
            <ScrollView style={{ flexShrink: 1 }}>
              {options.map((o) => {
                const on = o.value === value;
                return (
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    key={o.value}
                    onPress={() => {
                      onChange(o.value);
                      setOpen(false);
                    }}
                    style={[s.option, on && { backgroundColor: c.primarySoft }]}
                  >
                    {o.icon}
                    <Text style={[s.optionText, on && { color: c.onSecondary, fontWeight: '600' }]}>{o.label}</Text>
                    {on ? <Ionicons name="checkmark" size={20} color={c.onSecondary} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
            <Button title="Cancel" kind="secondary" onPress={() => setOpen(false)} />
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

export interface SheetAction {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  destructive?: boolean;
}

/** A bottom sheet with a title and a list of actions. Closes after an action. */
export function ActionSheet({
  visible,
  title,
  subtitle,
  header,
  actions,
  onClose,
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  header?: ReactNode;
  actions: SheetAction[];
  onClose: () => void;
}) {
  const c = useTheme();
  const s = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose}>
        <Pressable style={[s.sheet, { paddingBottom: 16 + Math.max(insets.bottom, 12) }]}>
          <ScrollView bounces={false} showsVerticalScrollIndicator={false}>
          {header}
          <Text style={s.sheetTitle}>{title}</Text>
          {subtitle ? <Text style={[s.optionText, { color: c.muted, marginLeft: 8, marginTop: -6, marginBottom: 8, flex: 0 }]}>{subtitle}</Text> : null}
          {actions.map((a) => (
            <Pressable
              accessibilityRole="button"
              key={a.label}
              onPress={() => {
                onClose();
                a.onPress();
              }}
              style={s.option}
            >
              {a.icon ? <Ionicons name={a.icon} size={22} color={a.destructive ? c.bad : c.primary} /> : null}
              <Text style={[s.optionText, a.destructive && { color: c.bad }]}>{a.label}</Text>
            </Pressable>
          ))}
          <Pressable onPress={onClose} style={[s.option, { justifyContent: 'center' }]}>
            <Text style={[s.optionText, { flex: 0, color: c.muted }]}>Cancel</Text>
          </Pressable>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function Field({ label, children, hint, style }: { label: string; children: ReactNode; hint?: string; style?: StyleProp<ViewStyle> }) {
  const s = useStyles();
  return (
    <View style={[s.field, style]}>
      <Text style={s.label}>{label}</Text>
      {children}
      {hint ? <Text style={s.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Input(props: TextInputProps) {
  const c = useTheme();
  const s = useStyles();
  return <TextInput placeholderTextColor={c.faint} {...props} style={[s.input, props.style]} />;
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** One animated progress ring. */
export function Ring({
  value,
  total,
  size = 120,
  stroke = 12,
  color,
  track,
  children,
}: {
  value: number;
  total: number;
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  children?: ReactNode;
}) {
  const c = useTheme();
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const pct = total === 0 ? 0 : Math.min(1, value / total);
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, { toValue: pct, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [pct, anim]);
  const offset = anim.interpolate({ inputRange: [0, 1], outputRange: [circ, 0] });
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track ?? c.sunken} strokeWidth={stroke} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color ?? (pct >= 1 ? c.good : c.primary)}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={`${circ} ${circ}`}
          strokeDashoffset={offset}
          strokeLinecap="round"
          rotation={-90}
          origin={`${size / 2}, ${size / 2}`}
        />
      </Svg>
      {children}
    </View>
  );
}

/** Three nested rings, outermost first. */
export function Rings({
  rings,
  size = 150,
  stroke = 14,
  gap = 4,
  track,
  children,
}: {
  rings: { value: number; total: number; color: string }[];
  size?: number;
  stroke?: number;
  gap?: number;
  track: string;
  children?: ReactNode;
}) {
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {rings.map((r, i) => {
        const s = size - i * 2 * (stroke + gap);
        return (
          <View key={i} style={{ position: 'absolute' }}>
            <Ring value={r.value} total={r.total} size={s} stroke={stroke} color={r.color} track={track} />
          </View>
        );
      })}
      {children}
    </View>
  );
}

/** Shared section wrapper. Content appears immediately when navigating or scrolling. */
export function FadeIn({ children, style }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={style}>{children}</View>;
}

/** #RRGGBB plus an opacity, as #RRGGBBAA. */
function withAlpha(hex: string, alpha: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  return hex + Math.round(alpha * 255).toString(16).padStart(2, '0').toUpperCase();
}

const useStyles = makeStyles((c) => ({
  card: {
    backgroundColor: c.card,
    borderRadius: radius.card,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: c.border,
  },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, marginBottom: 10, paddingHorizontal: 4 },
  sectionTitle: { ...TYPE.section, fontWeight: '600', color: c.text },
  button: {
    flexDirection: 'row',
    gap: space[2],
    minHeight: TOUCH_TARGET,
    paddingVertical: space[2],
    paddingHorizontal: space[5],
    borderRadius: radius.button,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonSmall: { paddingHorizontal: space[4] },
  buttonText_: { paddingHorizontal: space[2] },
  buttonText: { ...TYPE.body, fontWeight: '600', textAlign: 'center', flexShrink: 1 },
  buttonTextSmall: { ...TYPE.label },
  chip: {
    minHeight: 40,
    justifyContent: 'center',
    paddingVertical: space[1],
    paddingHorizontal: space[4],
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: c.controlBorder,
    backgroundColor: c.card,
    marginRight: space[2],
    marginBottom: space[2],
  },
  chipText: { ...TYPE.label, color: c.text, fontWeight: '500' },
  field: { marginBottom: space[4] },
  label: { ...TYPE.label, fontWeight: '600', color: c.text, marginBottom: space[2] },
  hint: { ...TYPE.caption, color: c.muted, marginTop: space[2] },
  input: {
    minHeight: TOUCH_TARGET,
    borderWidth: 1,
    borderColor: c.controlBorder,
    borderRadius: radius.input,
    paddingHorizontal: space[3],
    paddingVertical: space[2],
    fontSize: TYPE.body.fontSize,
    color: c.text,
    backgroundColor: c.bg,
    fontFamily: FONT.regular,
  },
  select: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  selectText: { flex: 1, ...TYPE.body, color: c.text },
  backdrop: { flex: 1, backgroundColor: c.scrim, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: c.card,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: c.border,
    padding: space[4],
    maxHeight: '90%',
  },
  sheetTitle: { ...TYPE.section, fontWeight: '600', color: c.text, marginBottom: space[3], marginLeft: space[3] },
  option: {
    minHeight: TOUCH_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: space[2],
    paddingHorizontal: space[3],
    borderRadius: space[2],
  },
  optionText: { flex: 1, ...TYPE.body, color: c.text },
}));
