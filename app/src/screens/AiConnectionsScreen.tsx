import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Switch, Text, View } from 'react-native';
import { acceptPlan, dismissPlan, fetchAiSettings, fetchSuggestedPlans, saveAiSettings } from '../lib/ai';
import type { AiSettings, SuggestedPlan } from '../lib/ai';
import { errorMessage } from '../lib/challenges';
import { Action, Page, ui } from '../components/AccountUI';
// Use the same Supabase project as the app for the hosted MCP endpoint.
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.replace(/\/+$/, '');
const mcpUrl = supabaseUrl ? `${supabaseUrl}/functions/v1/mcp` : '';

const WORKOUT_PLAN_PROMPT =
  'Create a workout plan for next week. If my Ascend goals and recent workouts ' +
  'are available, use them. Otherwise, ask me about my goals, schedule, and ' +
  'available equipment. Use the Ascend create_workout_plan tool to submit ' +
  'the plan as a suggestion for me to review in Ascend.';


export default function AiConnectionsScreen({ onBack, onPlanAccepted }: { onBack: () => void; onPlanAccepted: () => void }) {
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [plans, setPlans] = useState<SuggestedPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const pending = useRef(false);
  useEffect(() => {
    let active = true; setLoading(true); setError('');
    Promise.all([fetchAiSettings(), fetchSuggestedPlans()]).then(([s, p]) => { if (active) { setSettings(s); setPlans(p); } }).catch(e => { if (active) setError(errorMessage(e)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [revision]);
  async function save() {
    if (!settings || pending.current) return;
    pending.current = true; setBusy(true); setError(''); setNotice('');
    try { 
      setSettings(await saveAiSettings(settings.canRead, settings.canMakePlans)); 
      setNotice('Permissions saved.'); } catch (e) { 
      setError(errorMessage(e)); } finally { pending.current = false; 
        setBusy(false); }
  }
      // Reuse the screen's existing status messages for clipboard feedback.
  async function copyText(value: string, successMessage: string) {
    setNotice('');
    setError('');

    try {
      const copied = await Clipboard.setStringAsync(value);
      if (copied) {
        setNotice(successMessage);
      } else {
        setError('Could not copy. Please try again.');
      }
    } catch {
      setError('Could not copy. Please try again.');
    }
  }

   async function decide(id: string, accept: boolean) {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError(''); setNotice('');
    try { await (accept ? acceptPlan(id) : dismissPlan(id)); 
      setPlans(p => p.filter(item => item.id !== id)); 
      if (accept) onPlanAccepted(); // so Today's Workout on Home shows the new plan
      setNotice(accept ? 'Plan accepted.' : 'Suggestion dismissed.'); } catch (e) { 
        setError(errorMessage(e)); } finally { pending.current = false; setBusy(false); }
  }
  return <Page title="AI connections" 
  eyebrow="Your assistant, your choice" onBack={onBack}>
    {!!error && <Text accessibilityRole="alert" 
    style={ui.error}>{error}</Text>}
    {!!notice && <Text accessibilityLiveRegion="polite" 
    style={ui.body}>{notice}</Text>}
    {loading ? <ActivityIndicator color="#006868" /> : <>
            {/* The assistant connects through OAuth and submits a plan for review. */}
      <View style={ui.card}>
        <Text style={ui.name}>Connect an AI assistant</Text>
        <Text style={ui.body}>
          Add the connection URL as a custom connector in your assistant.
          Sign in to Ascend and approve the connection when prompted.
        </Text>
        {mcpUrl ? (
          <Text selectable style={ui.body}>{mcpUrl}</Text>
        ) : (
          <Text style={ui.body}>The connection URL is unavailable.</Text>
        )}
        <Action
          title="Copy connection URL"
          disabled={busy || !mcpUrl}
          onPress={() => { void copyText(mcpUrl, 'Connection URL copied.'); }}
        />
        <Text style={ui.body}>
          After connecting, enable and save Suggest weekly plans below.
          To personalize the plan using your goals and workouts, also enable
          Read fitness data. Paste the prompt into your assistant, then return
          here and tap Refresh once it submits a plan.
        </Text>
        <Action
          title="Copy workout plan prompt"
          disabled={busy}
          onPress={() => { void copyText(WORKOUT_PLAN_PROMPT, 'Workout plan prompt copied.'); }}
        />
      </View>
      {settings && <View style={ui.card}>
        <Text style={ui.body}>Choose what your connected assistant can access.</Text>
        <View style={ui.row}><View style={ui.grow}>
          <Text style={ui.name}>Read fitness data</Text>
          <Text style={ui.body}>Workouts, goals, progress, and plans</Text>
          </View><Switch accessibilityLabel="Allow assistant to read fitness data" 
          disabled={busy} 
          value={settings.canRead} 
          onValueChange={value => setSettings({ ...settings, canRead: value })} 
          trackColor={{ true: '#006868' }} /></View>
        <View style={ui.row}><View style={ui.grow}>
          <Text style={ui.name}>Suggest weekly plans</Text>
          <Text style={ui.body}>Review suggestions before accepting</Text>
          </View><Switch accessibilityLabel="Allow assistant to suggest plans" 
          disabled={busy} 
          value={settings.canMakePlans} 
          onValueChange={value => setSettings({ ...settings, 
          canMakePlans: value })} trackColor={{ true: '#006868' }} /></View>
        <Action title={busy ? 'Please wait…' : 'Save permissions'} disabled={busy} onPress={() => { void save(); }} /></View>}
      <Text style={ui.name}>Suggested weekly plans</Text>
      {!plans.length && <View style={ui.card}><Text style={ui.body}>No suggested plans yet.</Text></View>}
      {plans.map(plan => <View key={plan.id} style={ui.card}>
        <Text style={ui.name}>Week of {plan.weekStart}</Text>
        <Text style={ui.body}>{plan.totalMinutes} planned minutes</Text>{!!plan.note && <Text style={ui.body}>{plan.note}</Text>}{plan.items.map(item => 
        <View key={item.day}>
          <Text style={ui.name}>{item.dayLabel} · {item.workoutType} · {item.minutes} min</Text>{!!item.details && <Text style={ui.body}>{item.details}</Text>}
          </View>)}
          <Action title="Accept plan" 
                  disabled={busy} onPress={() => { 
                    void decide(plan.id, true); }} />
                    <Action title="Dismiss" 
                    disabled={busy} onPress={() => { 
                      void decide(plan.id, false); }} />
                      </View>)}
    </>}
    <Action title="Refresh" disabled={busy || loading} onPress={() => setRevision(v => v + 1)} />
  </Page>;
}
