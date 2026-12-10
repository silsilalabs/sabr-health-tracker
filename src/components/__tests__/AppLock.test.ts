import { describe, expect, it, vi } from 'vitest';

vi.mock('@expo/vector-icons/Ionicons', () => ({ default: () => null }));
vi.mock('expo-local-authentication', () => ({}));
vi.mock('expo-screen-capture', () => ({}));
vi.mock('react-native', () => ({ AppState: {}, Platform: { OS: 'android' }, StyleSheet: {}, View: () => null }));
vi.mock('../../db/repo', () => ({}));
vi.mock('../../hooks/useData', () => ({}));
vi.mock('../../theme', () => ({}));
vi.mock('../ui', () => ({}));

const { nextLock } = await import('../AppLock');

const MIN = 60_000;
const none = { leftAt: null, authLeftAt: null };

describe('app lock', () => {
  it('locks right away when leaving the app with "immediately"', () => {
    expect(nextLock(none, { type: 'background', now: 0, authenticating: false }, { appLock: true, lockAfterMinutes: 0 }).lock).toBe(true);
    expect(nextLock(none, { type: 'background', now: 0, authenticating: false }, { appLock: false, lockAfterMinutes: 0 }).lock).toBe(false);
  });

  it('locks on return only after the chosen time away', () => {
    const lock = { appLock: true, lockAfterMinutes: 5 };
    const left = nextLock(none, { type: 'background', now: 0, authenticating: false }, lock);
    expect(left.lock).toBe(false);
    expect(nextLock(left, { type: 'active', now: 5 * MIN - 1, authenticating: false }, lock).lock).toBe(false);
    expect(nextLock(left, { type: 'active', now: 5 * MIN, authenticating: false }, lock).lock).toBe(true);
  });

  it('a good PIN unlock (which leaves the app briefly) stays unlocked', () => {
    const lock = { appLock: true, lockAfterMinutes: 0 };
    let t = nextLock(none, { type: 'background', now: 0, authenticating: true }, lock);
    expect(t.lock).toBe(false);
    t = nextLock(t, { type: 'active', now: 10 * MIN, authenticating: true }, lock);
    expect(t.lock).toBe(false);
    t = nextLock(t, { type: 'authDone', now: 10 * MIN, success: true, inBackground: false }, lock);
    expect(t).toEqual({ ...none, lock: false });
  });

  it('leaving during a settings prompt and then cancelling it still enforces the lock', () => {
    const lock = { appLock: true, lockAfterMinutes: 5 };
    const t = nextLock(none, { type: 'background', now: 0, authenticating: true }, lock);
    // Back in the app, prompt cancelled after the time away.
    expect(nextLock(t, { type: 'authDone', now: 6 * MIN, success: false, inBackground: false }, lock).lock).toBe(true);
    // Cancelled sooner than that: no lock.
    expect(nextLock(t, { type: 'authDone', now: 4 * MIN, success: false, inBackground: false }, lock).lock).toBe(false);
    // Still away when it fails: the time away counts from when the app was left.
    const bg = nextLock(t, { type: 'authDone', now: MIN, success: false, inBackground: true }, lock);
    expect(bg.leftAt).toBe(0);
    expect(nextLock(bg, { type: 'active', now: 6 * MIN, authenticating: false }, lock).lock).toBe(true);
  });
});
