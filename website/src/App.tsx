import { useEffect, useState } from 'react';
import {
  Card,
  Dialog,
  IconButton,
  ThemeProvider,
  VisuallyHidden,
} from '@silsilalabs/ui';
import type { ThemePreference } from '@silsilalabs/ui';
import { Check, Code2, Download, Moon, Sun } from 'lucide-react';
import {
  FEATURES,
  HERO_SHOT,
  SHOTS_VERSION,
  shotUrl,
  type ScreenshotItem,
} from './shots';

interface ReleaseInfo {
  version?: string;
  size?: number;
  published?: string;
}

function readInitialTheme(): ThemePreference {
  try {
    const stored = localStorage.getItem('theme');
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // Ignore storage failures in restricted browsers.
  }
  return 'system';
}

function resolveDark(pref: ThemePreference): boolean {
  if (pref === 'dark') return true;
  if (pref === 'light') return false;
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  );
}

const SMALLER_THINGS = [
  {
    title: 'Medicine search.',
    body: 'Common UAE brands like Panadol, Adol and Concor are built in. Online search is there if you turn it on.',
  },
  {
    title: 'Interaction check.',
    body: 'Your medicines against each other, alcohol and food, with an honest note that no list is complete.',
  },
  {
    title: 'Scan the box.',
    body: 'The name, strength and pack size are read on the phone.',
  },
  {
    title: 'Notes on how you feel.',
    body: 'Mood, symptoms and a few words for any day, plus a photo of each pill.',
  },
  {
    title: 'Home screen widgets.',
    body: "Today's progress with a Take button, or the whole day's list.",
  },
  {
    title: 'Routines.',
    body: 'Medicines you take together, like Breakfast at 8:00, share one reminder with Take all.',
  },
  {
    title: 'Food timers.',
    body: 'After an empty-stomach medicine, a countdown tells you when you can eat.',
  },
  {
    title: 'Learns your timing.',
    body: 'If you always take a dose 40 minutes late, Sabr offers to move the reminder.',
  },
  {
    title: 'Backups you own.',
    body: 'A password-locked file, saved to Google Drive or anywhere, by hand or every week.',
  },
  {
    title: 'Light, dark and true black.',
    body: 'For OLED screens and late-night doses.',
  },
] as const;

const PRIVACY_CHECKS = [
  {
    title: 'Nothing leaves the phone out of the box.',
    body: 'Online medicine search is off by default, and when on it sends only a medicine name.',
  },
  {
    title: "Reminders don't name your medicines",
    body: 'unless you choose to. By default they say "Time for your 8:00 dose".',
  },
  {
    title: "Google's cloud backup is turned off",
    body: 'for the app. Make your own password-locked backup and keep it wherever you like.',
  },
  {
    title: 'App lock',
    body: 'with your fingerprint, face or phone PIN, if you want one.',
  },
  {
    title: 'Caregiver sharing is optional',
    body: "and runs on a server you host yourself, encrypted on the phone first so the server can't read it.",
  },
  {
    title: "This website doesn't track you either.",
    body: 'No cookies, no analytics, no third-party scripts or fonts.',
  },
] as const;

export function App() {
  const [themePref, setThemePref] = useState<ThemePreference>(readInitialTheme);
  const [activeShot, setActiveShot] = useState<ScreenshotItem | null>(null);
  const [releaseText, setReleaseText] = useState(
    'Latest version, free, no account needed.',
  );

  const isDark = resolveDark(themePref);
  const isEmbedded =
    typeof window !== 'undefined' && window.top !== window.self;
  const externalLinkProps = isEmbedded
    ? ({ target: '_blank', rel: 'noopener' } as const)
    : {};

  useEffect(() => {
    const syncThemeColor = () => {
      const bg = getComputedStyle(document.documentElement)
        .getPropertyValue('--sl-canvas')
        .trim();
      if (!bg) return;
      document
        .querySelectorAll('meta[name="theme-color"]')
        .forEach((meta) => {
          meta.setAttribute('content', bg);
          meta.removeAttribute('media');
        });
    };
    const frame = requestAnimationFrame(syncThemeColor);
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', syncThemeColor);
    return () => {
      cancelAnimationFrame(frame);
      mq.removeEventListener('change', syncThemeColor);
    };
  }, [themePref]);

  useEffect(() => {
    let active = true;
    fetch('/api/latest')
      .then((r) => (r.ok ? (r.json() as Promise<ReleaseInfo>) : null))
      .then((rel) => {
        if (!active || !rel?.version) return;
        const mb = rel.size
          ? `, ${Math.round(rel.size / 1048576)} MB`
          : '';
        const date = rel.published
          ? `, released ${new Date(rel.published).toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}`
          : '';
        setReleaseText(
          `Version ${rel.version}${mb}${date}. Free, no account needed.`,
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  function toggleTheme() {
    const mediaDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const nextDark = !isDark;
    const nextPref: ThemePreference =
      nextDark === mediaDark ? 'system' : nextDark ? 'dark' : 'light';
    setThemePref(nextPref);
    try {
      if (nextPref === 'system') localStorage.removeItem('theme');
      else localStorage.setItem('theme', nextPref);
    } catch {
      // Ignore storage errors.
    }
  }

  return (
    <ThemeProvider
      brand="sabr"
      theme={themePref}
      messages={{ app: 'Sabr', appFull: 'Sabr Health Tracker' }}
    >
      <VisuallyHidden focusable>
        <a href="#main">Skip to content</a>
      </VisuallyHidden>

      <header className="sabr-top">
        <div className="sabr-wrap sabr-top-row">
          <a className="sabr-brand" href="#" aria-label="Sabr, back to top">
            <img
              src={isDark ? '/favicon.svg' : '/logo-light.svg'}
              width={30}
              height={30}
              alt=""
            />
            <span>Sabr</span>
          </a>
          <nav className="sabr-nav" aria-label="Sections">
            <a href="#features">Features</a>
            <a href="#privacy">Privacy</a>
            <a href="#install">Install</a>
            <a href="#contact">Contact</a>
          </nav>
          <IconButton
            icon={isDark ? Sun : Moon}
            label="Switch colour theme"
            title="Switch colour theme"
            variant="secondary"
            size="sm"
            onClick={toggleTheme}
          />
        </div>
      </header>

      <main id="main">
        <section className="sabr-hero sabr-wrap">
          <div className="sabr-hero-text">
            <p className="sabr-kicker">
              Medicine and health reminders for Android
            </p>
            <h1>Take your medicines on time, and know that you did.</h1>
            <p className="sabr-lead">
              Do you struggle to take your meds on time? Do you forget how many
              tablets you&apos;re meant to take, and when? Have you ever stood
              in the kitchen wondering whether you actually took this
              morning&apos;s dose, or just thought about taking it?
            </p>
            <p>
              Sabr knows your schedule, asks &quot;did you take it?&quot;, and
              remembers the answer. It&apos;s free, open source, and keeps
              everything on your phone.
            </p>
            <div className="sabr-cta">
              <a
                className="sl-button sl-button--primary sl-button--md"
                href="/download"
                data-download=""
                {...externalLinkProps}
              >
                <Download size={18} aria-hidden="true" />
                Download for Android
              </a>
              <a
                className="sl-button sl-button--secondary sl-button--md"
                href="https://github.com/silsilalabs/sabr-health-tracker"
                {...externalLinkProps}
              >
                <Code2 size={18} aria-hidden="true" />
                Source on GitHub
              </a>
            </div>
            <p className="sabr-fine">{releaseText}</p>
          </div>
          <figure className="sabr-phone sabr-hero-phone">
            <a
              className="sabr-shot-link"
              href={shotUrl(HERO_SHOT.name)}
              aria-label={`Enlarge ${HERO_SHOT.caption} screenshot`}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                e.preventDefault();
                setActiveShot(HERO_SHOT);
              }}
            >
              <img
                src={shotUrl(HERO_SHOT.name)}
                width={720}
                height={1600}
                alt={HERO_SHOT.alt}
              />
            </a>
          </figure>
        </section>

        <section className="sabr-why">
          <div className="sabr-wrap sabr-narrow">
            <p>
              If you take one pill a day, a phone alarm is probably enough. Once
              it&apos;s five medicines, some twice a day, one only on Fridays
              and one every other week, alarms stop being enough. You need
              something that knows the schedule and keeps track of what
              you&apos;ve actually taken.
            </p>
            <p className="sabr-name">
              <span lang="ar" dir="rtl">
                صبر
              </span>{' '}
              Sabr means patience. It started in the UAE as a simple, private
              replacement for Samsung Health&apos;s Medications feature, which
              isn&apos;t available in every country.
            </p>
          </div>
        </section>

        <section id="features" className="sabr-features sabr-wrap">
          <h2>What it does</h2>
          <p className="sabr-gallery-note">
            Screens from Sabr v{SHOTS_VERSION} on Android in dark mode, with
            sample data. Select a screenshot to enlarge it.
          </p>

          {FEATURES.map((feature) => (
            <article
              key={feature.heading}
              className={
                feature.flip ? 'sabr-feature sabr-feature--flip' : 'sabr-feature'
              }
            >
              {feature.kind === 'notification' ? (
                <figure
                  className="sabr-notif-demo"
                  aria-label="Example reminder with Taken, Snooze and Skip buttons"
                >
                  <Card className="sabr-notif" padding="4">
                    <div className="sabr-notif-head">
                      <img src="/favicon.svg" width={18} height={18} alt="" />
                      Sabr <span>now</span>
                    </div>
                    <p className="sabr-notif-title">Time for your 8:00 dose</p>
                    <p className="sabr-notif-body">2 medicines due</p>
                    <div className="sabr-notif-actions">
                      <span>Taken</span>
                      <span>Snooze</span>
                      <span>Skip</span>
                    </div>
                  </Card>
                  <figcaption>
                    Medicine names stay off the lock screen unless you turn them
                    on.
                  </figcaption>
                </figure>
              ) : (
                feature.shot && (
                  <figure className="sabr-phone">
                    <a
                      className="sabr-shot-link"
                      href={shotUrl(feature.shot.name)}
                      aria-label={`Enlarge ${feature.shot.caption} screenshot`}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
                          return;
                        }
                        e.preventDefault();
                        if (feature.shot) setActiveShot(feature.shot);
                      }}
                    >
                      <img
                        src={shotUrl(feature.shot.name)}
                        width={720}
                        height={1600}
                        loading="lazy"
                        alt={feature.shot.alt}
                      />
                    </a>
                  </figure>
                )
              )}
              <div>
                <h3>{feature.heading}</h3>
                <p>{feature.body}</p>
              </div>
            </article>
          ))}

          <Card className="sabr-more" padding="5">
            <h3>And the smaller things</h3>
            <ul>
              {SMALLER_THINGS.map((item) => (
                <li key={item.title}>
                  <strong>{item.title}</strong> {item.body}
                </li>
              ))}
            </ul>
          </Card>
        </section>

        <section id="privacy" className="sabr-privacy">
          <div className="sabr-wrap sabr-split">
            <div>
              <h2>Your medicines are your business</h2>
              <p>
                Sabr has no account, no ads, no analytics and no crash reports.
                Your medicines, times and history live in a database on your
                phone, and nowhere else.
              </p>
              <p>
                Anything that could share or show what you take is off until you
                turn it on yourself.
              </p>
              <p>
                <a
                  href="https://github.com/silsilalabs/sabr-health-tracker/blob/main/PRIVACY.md"
                  {...externalLinkProps}
                >
                  Read exactly what is sent, and to whom
                </a>
              </p>
            </div>
            <ul className="sabr-checks">
              {PRIVACY_CHECKS.map((item) => (
                <li key={item.title}>
                  <span className="sabr-check-badge" aria-hidden="true">
                    <Check size={14} strokeWidth={2.6} />
                  </span>
                  <span>
                    <b>{item.title}</b> {item.body}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="open-source" className="sabr-open">
          <div className="sabr-wrap sabr-narrow">
            <h2>Free and open source</h2>
            <p>
              Sabr Health Tracker is released under the GPL-3.0 licence. Every
              line of it is on GitHub, so anyone can read how it works, build it
              themselves, check that it does what this page says, or make it
              better. It will stay free.
            </p>
            <p className="sabr-links">
              <a
                href="https://github.com/silsilalabs/sabr-health-tracker"
                {...externalLinkProps}
              >
                Browse the code
              </a>
              <a
                href="https://github.com/silsilalabs/sabr-health-tracker/releases"
                {...externalLinkProps}
              >
                Every version and its notes
              </a>
              <a
                href="https://github.com/silsilalabs/sabr-health-tracker/blob/main/LICENSE"
                {...externalLinkProps}
              >
                GPL-3.0 licence
              </a>
            </p>
          </div>
        </section>

        <section id="install" className="sabr-install">
          <div className="sabr-wrap">
            <h2>Install on Android</h2>
            <ol className="sabr-steps">
              <li>
                <h3>Download</h3>
                <p>
                  On your phone, tap{' '}
                  <a href="/download" data-download="" {...externalLinkProps}>
                    Download for Android
                  </a>{' '}
                  to get the latest <code>.apk</code> from GitHub.
                </p>
              </li>
              <li>
                <h3>Open it</h3>
                <p>
                  Android asks once to allow installs from your browser or files
                  app. Allow it, then install.
                </p>
              </li>
              <li>
                <h3>Let reminders through</h3>
                <p>
                  In Sabr&apos;s Settings, allow Notifications and Alarms, set
                  Battery to Unrestricted, and send a test reminder. On Samsung,
                  make sure Sabr isn&apos;t in &quot;Sleeping apps&quot;.
                </p>
              </li>
            </ol>
            <p className="sabr-fine">
              Sabr isn&apos;t on the Play Store yet. Updates install over the
              old version and keep your data. An iPhone version is planned.
            </p>
          </div>
        </section>

        <section id="contact" className="sabr-contact">
          <div className="sabr-wrap sabr-narrow">
            <h2>Contact</h2>
            <p>
              Found a bug, missing a schedule your doctor gave you, or have an
              idea? Open an issue on GitHub so everyone with the same question
              can see the answer, or email me.
            </p>
            <p className="sabr-links">
              <a href="mailto:danishalidev@gmail.com?subject=Sabr%20Health%20Tracker">
                danishalidev@gmail.com
              </a>
              <a
                href="https://github.com/silsilalabs/sabr-health-tracker/issues/new"
                {...externalLinkProps}
              >
                Report a problem on GitHub
              </a>
              <a href="https://silsilalabs.com" {...externalLinkProps}>
                Silsila Labs
              </a>
            </p>
          </div>
        </section>
      </main>

      <Dialog
        open={activeShot !== null}
        onOpenChange={(open) => {
          if (!open) setActiveShot(null);
        }}
        title={activeShot?.caption ?? 'Sabr screenshot'}
        size="sm"
        className="sabr-shot-dialog"
      >
        {activeShot && (
          <figure className="sabr-shot-figure">
            <img
              src={shotUrl(activeShot.name)}
              alt={activeShot.alt}
              width={720}
              height={1600}
            />
            <figcaption>
              Sabr v{SHOTS_VERSION} on Android · sample data
            </figcaption>
          </figure>
        )}
      </Dialog>

      <footer className="sabr-foot">
        <div className="sabr-wrap">
          <p>
            Sabr Health Tracker is a reminder tool, not medical advice. Always
            follow your doctor&apos;s or pharmacist&apos;s instructions.
          </p>
          <p>
            Part of Silsila Labs · Made in the UAE. Free software under the
            GPL-3.0. This site sets no cookies and runs no analytics.
          </p>
        </div>
      </footer>
    </ThemeProvider>
  );
}
