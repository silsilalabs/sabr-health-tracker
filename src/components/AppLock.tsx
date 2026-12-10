import Ionicons from '@expo/vector-icons/Ionicons';
import * as LocalAuthentication from 'expo-local-authentication';
import * as ScreenCapture from 'expo-screen-capture';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import * as repo from '../db/repo';
import { useSettings } from '../hooks/useData';
import { useTheme } from '../theme';
import { Button, Text } from './ui';

/** Whether the phone has a fingerprint, face or screen lock that can unlock the app. */
export async function canUseAppLock(): Promise<boolean> {
  try {
    const level = await LocalAuthentication.getEnrolledLevelAsync();
    return level !== LocalAuthentication.SecurityLevel.NONE;
  } catch {
    return false;
  }
}

/** When the app was left, kept outside React so the unlock prompt (used on other screens too) can see it. */
export interface LockTimes {
  /** Left the app with no prompt open. */
  leftAt: number | null;
  /** Left the app while a fingerprint/PIN prompt was open (the PIN screen does this too). */
  authLeftAt: number | null;
}

export type LockEvent =
  | { type: 'background' | 'active'; now: number; authenticating: boolean }
  | { type: 'authDone'; now: number; success: boolean; inBackground: boolean };

/**
 * The app lock's rules, kept pure so they can be tested. Returns the new times, and whether
 * to lock now. Leaving the app during a prompt counts only if the prompt then fails, so
 * the PIN screen can't re-lock a good unlock and cancelling it can't skip the lock.
 */
export function nextLock(t: LockTimes, e: LockEvent, lock: { appLock: boolean; lockAfterMinutes: number }): LockTimes & { lock: boolean } {
  const due = (from: number) => lock.appLock && e.now - from >= lock.lockAfterMinutes * 60_000;
  if (e.type === 'background') {
    if (e.authenticating) return { ...t, authLeftAt: t.authLeftAt ?? e.now, lock: false };
    // Lock before the phone takes its recent-apps picture, so nothing shows there or on return.
    return { ...t, leftAt: e.now, lock: lock.appLock && lock.lockAfterMinutes === 0 };
  }
  if (e.type !== 'authDone') {
    if (e.authenticating || t.leftAt == null) return { ...t, lock: false };
    return { ...t, leftAt: null, lock: due(t.leftAt) };
  }
  if (e.success || t.authLeftAt == null) return { leftAt: null, authLeftAt: null, lock: false };
  // The prompt failed or was cancelled after leaving the app: count that time away.
  if (e.inBackground) return { leftAt: t.authLeftAt, authLeftAt: null, lock: lock.appLock && lock.lockAfterMinutes === 0 };
  return { leftAt: null, authLeftAt: null, lock: due(t.authLeftAt) };
}

let authenticating = false;
let times: LockTimes = { leftAt: null, authLeftAt: null };
let onLock: (() => void) | null = null;

function apply(e: LockEvent) {
  const { lock, ...rest } = nextLock(times, e, repo.getSettings());
  times = rest;
  if (lock) onLock?.();
}

/** Asks for fingerprint, face or the phone's PIN, pattern or password. */
export async function unlockWithDevice(prompt = 'Unlock Sabr'): Promise<boolean> {
  authenticating = true;
  let ok = false;
  try {
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: prompt, disableDeviceFallback: false, cancelLabel: 'Cancel' });
    ok = r.success;
  } catch {
    ok = false;
  } finally {
    authenticating = false;
    apply({ type: 'authDone', now: Date.now(), success: ok, inBackground: AppState.currentState !== 'active' });
  }
  return ok;
}

/**
 * Covers the app until it's unlocked, when the app lock is on. Locks again when the app
 * comes back after being away longer than the chosen time. Reminders and their buttons keep
 * working while locked, because they don't open the app.
 */
export function AppLockGate({ children }: { children: ReactNode }) {
  const settings = useSettings();
  const c = useTheme();
  const [locked, setLocked] = useState(() => repo.getSettings().appLock);
  const asking = useRef(false);
  const lockedNow = useRef(locked);
  lockedNow.current = locked;

  const tryUnlock = useCallback(async () => {
    // Never prompt while in the background (we lock there on purpose); 'active' asks again.
    if (asking.current || AppState.currentState !== 'active') return;
    asking.current = true;
    const ok = await unlockWithDevice();
    asking.current = false;
    if (ok) setLocked(false);
  }, []);

  useEffect(() => {
    if (!settings.appLock) setLocked(false);
  }, [settings.appLock]);

  useEffect(() => {
    onLock = () => setLocked(true);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background' || s === 'active') apply({ type: s, now: Date.now(), authenticating });
      if (s === 'active' && lockedNow.current) void tryUnlock();
    });
    return () => {
      onLock = null;
      sub.remove();
    };
  }, [tryUnlock]);

  useEffect(() => {
    if (locked) tryUnlock();
  }, [locked, tryUnlock]);

  // Blank the app in the recent apps screen. On Android this also blocks screenshots.
  useEffect(() => {
    const on = settings.hideInRecents;
    (async () => {
      try {
        if (on) {
          await ScreenCapture.preventScreenCaptureAsync('recents');
          if (Platform.OS === 'ios') await ScreenCapture.enableAppSwitcherProtectionAsync(0.9);
        } else {
          await ScreenCapture.allowScreenCaptureAsync('recents');
          if (Platform.OS === 'ios') await ScreenCapture.disableAppSwitcherProtectionAsync();
        }
      } catch {
        // Not available on this phone; nothing to do.
      }
    })();
  }, [settings.hideInRecents]);

  return (
    <View style={{ flex: 1 }}>
      {/* Hidden from screen readers too while locked, not just covered. */}
      <View style={{ flex: 1 }} importantForAccessibility={locked ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={locked}>
        {children}
      </View>
      {locked ? (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', padding: 32 }]}>
          <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="lock-closed" size={38} color={c.primary} />
          </View>
          <Text style={{ fontSize: 24, fontWeight: '900', color: c.text, marginTop: 18 }}>Sabr is locked</Text>
          <Text style={{ fontSize: 15, color: c.muted, marginTop: 6, textAlign: 'center' }}>Use your fingerprint, face or phone PIN to open it.</Text>
          <Button title="Unlock" onPress={tryUnlock} style={{ marginTop: 24, alignSelf: 'stretch' }} />
        </View>
      ) : null}
    </View>
  );
}
