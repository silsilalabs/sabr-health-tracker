import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, Tabs } from 'expo-router';
import { StyleSheet, useWindowDimensions, View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSettings } from '../../hooks/useData';
import { FONT, useTheme } from '../../theme';

type IconName = keyof typeof Ionicons.glyphMap;

const icon =
  (inactive: IconName, active: IconName, activeBg: string) =>
  ({ color, focused }: { color: ColorValue; focused: boolean }) => (
    <View style={[styles.pill, focused && { backgroundColor: activeBg }]}>
      <Ionicons name={focused ? active : inactive} color={color as string} size={22} />
    </View>
  );

export default function TabsLayout() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const settings = useSettings();
  // First run, or the first open after updating to a version with features: setup comes first.
  if (!settings.setupDone) return <Redirect href="/setup" />;
  const tabs = settings.tabs;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        animation: 'none',
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.muted,
        tabBarLabelStyle: { fontFamily: FONT.semibold, fontSize: 12 },
        tabBarAllowFontScaling: true,
        tabBarLabelPosition: 'below-icon',
        tabBarStyle: {
          height: 68 + 16 * Math.max(0, fontScale - 1) + insets.bottom,
          paddingTop: 6,
          paddingBottom: 6 + insets.bottom,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: c.border,
          backgroundColor: c.tabBar,
          elevation: 0,
        },
        sceneStyle: { backgroundColor: c.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon('home-outline', 'home', c.primarySoft) }} />
      <Tabs.Screen name="meds" options={{ title: 'Medicine', tabBarIcon: icon('medkit-outline', 'medkit', c.primarySoft), href: tabs.meds ? undefined : null }} />
      <Tabs.Screen name="wellbeing" options={{ title: 'Health', tabBarIcon: icon('heart-outline', 'heart', c.primarySoft), href: tabs.health ? undefined : null }} />
      <Tabs.Screen name="progress" options={{ title: 'Insights', tabBarIcon: icon('stats-chart-outline', 'stats-chart', c.primarySoft), href: tabs.progress ? undefined : null }} />
      <Tabs.Screen name="calendar" options={{ title: 'History', tabBarIcon: icon('calendar-outline', 'calendar', c.primarySoft), href: tabs.history ? undefined : null }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  pill: {
    minWidth: 48,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
