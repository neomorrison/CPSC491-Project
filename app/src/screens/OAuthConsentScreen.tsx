import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { Action, ui } from '../components/AccountUI';
import { fetchAiSettings, saveAiSettings } from '../lib/ai';
import type { AiSettings } from '../lib/ai';
import { errorMessage } from '../lib/challenges';
import { decideConsent, fetchConsentRequest } from '../lib/oauthConsent';
import type { ConsentRequest } from '../lib/oauthConsent';

// Shown when an AI assistant asks to connect to the signed-in user's account.
// AuthGate makes the user sign in first, so by the time this renders we know who they are.
export default function OAuthConsentScreen({ authorizationId }: { authorizationId: string }) {
  const [request, setRequest] = useState<Extract<ConsentRequest, { kind: 'ask' }> | null>(null);
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [leaving, setLeaving] = useState(false);
  const pending = useRef(false);

  useEffect(() => {
    let active = true;

    Promise.all([fetchConsentRequest(authorizationId), fetchAiSettings()])
      .then(([found, current]) => {
        if (!active) return;

        // already allowed before: nothing to ask
        if (found.kind === 'redirect') {
          setLeaving(true);
          window.location.assign(found.url);
          return;
        }

        setRequest(found);
        setSettings(current);
      })
      .catch(e => {
        if (active) setError(errorMessage(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [authorizationId]);

  async function decide(allow: boolean) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');

    try {
      // the switches decide what the assistant can do once it is connected
      if (allow && settings) await saveAiSettings(settings.canRead, settings.canMakePlans);

      const url = await decideConsent(authorizationId, allow);
      setLeaving(true);
      window.location.assign(url);
    } catch (e) {
      setError(errorMessage(e));
      pending.current = false;
      setBusy(false);
    }
  }

  const nothingAllowed = !!settings && !settings.canRead && !settings.canMakePlans;

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.column}>
        <Text style={ui.eyebrow}>CONNECT AN ASSISTANT</Text>
        <Text style={ui.title}>{request ? `Allow ${request.clientName}?` : 'Connect an assistant'}</Text>

        {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}

        {(loading || leaving) && (
          <View style={ui.card}>
            <ActivityIndicator color="#006868" />
            <Text style={ui.body}>{leaving ? 'Taking you back to your assistant…' : 'Checking the request…'}</Text>
          </View>
        )}

        {!loading && !leaving && request && settings && (
          <>
            <View style={ui.card}>
              <Text style={ui.body}>
                {request.clientName} is asking to connect to your account. If you allow it, you will be sent back to{' '}
                {request.returnsTo}. Only allow this if you started it yourself, from an assistant you trust.
              </Text>
              <Text style={ui.body}>
                It never sees your password. It can't log workouts, change your XP or streak, or delete anything.
              </Text>
            </View>

            <View style={ui.card}>
              <Text style={ui.name}>Before you allow it</Text>
              <Text style={ui.body}>
                {request.clientName} is run by another company, not by Ascend. Ascend sends it the data you allow
                below, and what you tell it stays with that company under its own terms and privacy policy.
              </Text>
              <Text style={ui.body}>
                It gives general exercise guidance, not medical advice. It can't examine you, and what it says about
                pain or injuries has not been reviewed by a medical professional. It can be wrong, including about
                how serious an injury is. If you are hurt or unsure, see a professional before you train.
              </Text>
              <Text style={ui.body}>Only connect an assistant if you are 18 or older.</Text>
            </View>

            <View style={ui.card}>
              <Text style={ui.name}>What it can do</Text>

              <View style={ui.row}>
                <View style={ui.grow}>
                  <Text style={ui.name}>Read fitness data</Text>
                  <Text style={ui.body}>Workouts, goals, progress, and plans</Text>
                </View>
                <Switch
                  accessibilityLabel="Allow assistant to read fitness data"
                  disabled={busy}
                  value={settings.canRead}
                  onValueChange={value => setSettings({ ...settings, canRead: value })}
                  trackColor={{ true: '#006868' }}
                />
              </View>

              <View style={ui.row}>
                <View style={ui.grow}>
                  <Text style={ui.name}>Suggest weekly plans</Text>
                  <Text style={ui.body}>You review each suggestion before accepting it</Text>
                </View>
                <Switch
                  accessibilityLabel="Allow assistant to suggest plans"
                  disabled={busy}
                  value={settings.canMakePlans}
                  onValueChange={value => setSettings({ ...settings, canMakePlans: value })}
                  trackColor={{ true: '#006868' }}
                />
              </View>

              {nothingAllowed && (
                <Text style={ui.body}>
                  With both off, the assistant can connect but can't see or suggest anything. You can change these
                  later in Profile, under AI connections.
                </Text>
              )}
            </View>

            <Action title={busy ? 'Please wait…' : 'Allow'} disabled={busy} onPress={() => { void decide(true); }} />
            <Action title="Don't allow" danger disabled={busy} onPress={() => { void decide(false); }} />
          </>
        )}

        {!loading && !leaving && !request && (
          <View style={ui.card}>
            <Text style={ui.body}>
              This connection request can't be shown. It may have expired. Go back to your assistant and start
              connecting again.
            </Text>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, alignItems: 'center', padding: 20, backgroundColor: '#F4F7F7' },
  column: { width: '100%', maxWidth: 390, gap: 14, paddingTop: 24, paddingBottom: 24 },
});
