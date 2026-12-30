import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Share, View } from 'react-native';
import { confirm, popup } from '../components/Popup';
import { PageScroll } from '../components/Screen';
import { ToggleRow, useRowStyles } from '../components/ToggleRow';
import { Button, Card, Chip, Field, Input, SectionTitle, Text } from '../components/ui';
import { API_SCOPES, type ApiScope } from '../domain/publish';
import { useDbVersion, useSettings } from '../hooks/useData';
import * as api from '../sync/api';
import type { ApiKeyInfo, Session } from '../sync/backend';
import { getSession, sessionExpired } from '../sync/session';
import { useTheme } from '../theme';

const GUIDE = 'https://github.com/silsilalabs/sabr-health-tracker/blob/main/server/API.md';
const ENDS: { days: number | null; label: string }[] = [
  { days: null, label: 'Never' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
  { days: 365, label: '1 year' },
];

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const labelOf = (s: ApiScope) => API_SCOPES.find((x) => x.scope === s)?.label ?? s;

/** Optional: let your own programs read what you pick, with keys you can turn off. */
export default function ApiKeysScreen() {
  const c = useTheme();
  const st = useRowStyles();
  const settings = useSettings();
  useDbVersion();
  const { enabled, scopes } = settings.sync.api;
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [address, setAddress] = useState<string | null>(null);
  const [keys, setKeys] = useState<ApiKeyInfo[] | null>(null);
  const [keysError, setKeysError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<{ id: string; key: string } | null>(null);
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<ApiScope[]>([]);
  const [days, setDays] = useState<number | null>(null);

  useEffect(() => {
    getSession().then(setSession);
    api.apiAddress().then(setAddress);
  }, []);

  useEffect(() => {
    if (!enabled || !session) return;
    api
      .listKeys()
      .then((l) => {
        setKeys(l);
        setKeysError(null);
      })
      .catch((e) => setKeysError(e instanceof Error ? e.message : String(e)));
  }, [enabled, session]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      popup('Something went wrong', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const setScope = (scope: ApiScope, on: boolean) =>
    run(async () => {
      if (on && !enabled) {
        const ok = await confirm(
          'Let programs read this?',
          'Your backup stays encrypted. But what you pick here is stored on the server in readable form, so whoever runs the server can read it, and so can anyone you give a key to.',
          'Turn on',
        );
        if (!ok) return;
      }
      const next = on ? [...scopes, scope] : scopes.filter((s) => s !== scope);
      if (!on) setPicked((l) => l.filter((s) => s !== scope));
      await api.setApiScopes(next);
    });

  const turnOff = () =>
    run(async () => {
      if (!(await confirm('Turn off the API?', 'Every key stops working, and everything readable is deleted from the server. Your encrypted backup stays.', 'Turn off', { destructive: true }))) return;
      await api.withdrawApi();
      setKeys(null);
      setMade(null);
      setPicked([]);
    });

  const create = () =>
    run(async () => {
      const r = await api.createKey({ name, scopes: picked, days });
      setMade({ id: r.info.id, key: r.key });
      setKeys((l) => [r.info, ...(l ?? [])]);
      setName('');
      setPicked([]);
      setDays(null);
    });

  const remove = (k: ApiKeyInfo) =>
    run(async () => {
      if (!(await confirm('Turn off this key?', `Anything using "${k.name}" stops working at once. What it already read stays with it.`, 'Turn off', { destructive: true }))) return;
      await api.deleteKey(k.id);
      setKeys((l) => (l ?? []).filter((x) => x.id !== k.id));
      if (made?.id === k.id) setMade(null);
    });

  const error = api.publishError();
  const last = api.lastPublished();
  const [now] = useState(() => Date.now());

  return (
    <PageScroll contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <Text style={st.hint}>
        Let your own programs, such as a spreadsheet or a home dashboard, read data from Sabr. They can't change anything. Off until you pick something below.
      </Text>

      {settings.fullyLocal ? (
        <Text style={[st.hint, { color: c.warn, marginTop: 10 }]}>Fully local is on, so nothing new is sent. Turn it off in Settings, Privacy to use this.</Text>
      ) : session === undefined ? (
        <ActivityIndicator style={{ marginTop: 20 }} />
      ) : !session || sessionExpired() ? (
        <Card style={{ marginTop: 14 }}>
          <Text style={st.hint}>Programs read from the server you sign in to, the Sabr server or your own.</Text>
          <Button title="Sign in first" kind="secondary" onPress={() => router.replace('/sync')} style={{ marginTop: 10 }} />
        </Card>
      ) : (
        <>
          <SectionTitle>What programs may read</SectionTitle>
          <Card>
            {API_SCOPES.map((s) => (
              <ToggleRow key={s.scope} label={s.label} hint={s.hint} value={scopes.includes(s.scope)} onChange={(v) => setScope(s.scope, v)} disabled={busy} />
            ))}
            <Text style={st.hint}>This month and the 12 before it. Stored on the server in readable form, unlike your backup. Notes you write and photos are never included.</Text>
            {enabled && last ? <Text style={[st.hint, { marginTop: 6 }]}>Kept up to date by itself. Last checked {new Date(last).toLocaleString()}.</Text> : null}
            {enabled && error ? <Text style={[st.hint, { color: c.bad, marginTop: 6 }]}>The last update did not go through: {error}</Text> : null}
            {enabled ? <Button title="Turn off and delete it all" kind="text" small onPress={turnOff} disabled={busy} style={{ alignSelf: 'flex-start', marginTop: 8 }} /> : null}
          </Card>

          {enabled ? (
            <>
              <SectionTitle>Keys</SectionTitle>
              {made ? (
                <Card style={{ marginBottom: 12 }}>
                  <Text style={st.label}>Copy your new key now. It won't be shown again.</Text>
                  <Text selectable style={[st.hint, { color: c.text, marginTop: 8 }]}>
                    {made.key}
                  </Text>
                  <Text style={[st.hint, { marginTop: 8 }]}>Anyone with this key can read what you chose, so keep it like a password.</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 10 }}>
                    <Button title="Send or copy" kind="secondary" small onPress={() => void Share.share({ message: made.key })} />
                    <Button title="Done" kind="text" small onPress={() => setMade(null)} />
                  </View>
                </Card>
              ) : null}
              <Card>
                {keysError ? <Text style={[st.hint, { color: c.bad }]}>{keysError}</Text> : keys === null ? <ActivityIndicator /> : null}
                {keys?.length === 0 ? <Text style={st.hint}>No keys yet.</Text> : null}
                {keys?.map((k) => (
                  <View key={k.id} style={st.row}>
                    <View style={{ flex: 1 }}>
                      <Text style={st.label}>{k.name}</Text>
                      <Text style={st.hint}>{k.preview}</Text>
                      <Text style={st.hint}>{k.scopes.map(labelOf).join(', ')}</Text>
                      <Text style={st.hint}>
                        {k.lastUsed ? `Last used ${day(k.lastUsed)}` : 'Never used'}
                        {k.expires ? `. ${new Date(k.expires).getTime() <= now ? 'Ended' : 'Ends'} ${day(k.expires)}` : ''}
                      </Text>
                    </View>
                    <Button title="Turn off" kind="text" small onPress={() => remove(k)} disabled={busy} />
                  </View>
                ))}
              </Card>

              {scopes.length ? (
                <>
                  <SectionTitle>New key</SectionTitle>
                  <Card>
                    <Field label="Name">
                      <Input value={name} onChangeText={setName} placeholder="What will use it, like My spreadsheet" maxLength={60} />
                    </Field>
                    <Text style={[st.label, { marginBottom: 6 }]}>What it can read</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                      {scopes.map((s) => (
                        <Chip key={s} label={labelOf(s)} selected={picked.includes(s)} onPress={() => setPicked((l) => (l.includes(s) ? l.filter((x) => x !== s) : [...l, s]))} />
                      ))}
                    </View>
                    <Text style={[st.label, { marginTop: 10, marginBottom: 6 }]}>Ends</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                      {ENDS.map((x) => (
                        <Chip key={x.label} label={x.label} selected={days === x.days} onPress={() => setDays(x.days)} />
                      ))}
                    </View>
                    <Button title="Make key" onPress={create} disabled={busy || !name.trim() || !picked.length} style={{ marginTop: 12 }} />
                  </Card>
                </>
              ) : null}

              <SectionTitle>Address</SectionTitle>
              <Card>
                <Text selectable style={[st.hint, { color: c.text }]}>
                  {address}
                </Text>
                <Button title="How to use it" kind="text" small onPress={() => Linking.openURL(GUIDE)} style={{ alignSelf: 'flex-start', marginTop: 8 }} />
              </Card>
            </>
          ) : null}
        </>
      )}
    </PageScroll>
  );
}
