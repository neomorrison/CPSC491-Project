import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Switch, Text, View } from 'react-native';
import { acceptPlan, dismissPlan, fetchAiSettings, fetchSuggestedPlans, saveAiSettings } from '../lib/ai';
import type { AiSettings, SuggestedPlan } from '../lib/ai';
import { errorMessage } from '../lib/challenges';
import { Action, Page, ui } from '../components/AccountUI';

export default function AiConnectionsScreen({ onBack }: { onBack: () => void }) {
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
    try { setSettings(await saveAiSettings(settings.canRead, settings.canMakePlans)); setNotice('Permissions saved.'); } catch (e) { setError(errorMessage(e)); } finally { pending.current = false; setBusy(false); }
  }
  async function decide(id: string, accept: boolean) {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError(''); setNotice('');
    try { await (accept ? acceptPlan(id) : dismissPlan(id)); setPlans(p => p.filter(item => item.id !== id)); setNotice(accept ? 'Plan accepted.' : 'Suggestion dismissed.'); } catch (e) { setError(errorMessage(e)); } finally { pending.current = false; setBusy(false); }
  }
  return <Page title="AI connections" eyebrow="Your assistant, your choice" onBack={onBack}>
    {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
    {!!notice && <Text accessibilityLiveRegion="polite" style={ui.body}>{notice}</Text>}
    {loading ? <ActivityIndicator color="#006868" /> : <>
      {settings && <View style={ui.card}><Text style={ui.body}>Connect your assistant through Ascend’s MCP setup. These permissions control its access; turning them on does not connect an assistant by itself.</Text>
        <View style={ui.row}><View style={ui.grow}><Text style={ui.name}>Read fitness data</Text><Text style={ui.body}>Workouts, goals, progress, and plans</Text></View><Switch accessibilityLabel="Allow assistant to read fitness data" disabled={busy} value={settings.canRead} onValueChange={value => setSettings({ ...settings, canRead: value })} trackColor={{ true: '#006868' }} /></View>
        <View style={ui.row}><View style={ui.grow}><Text style={ui.name}>Suggest weekly plans</Text><Text style={ui.body}>Review suggestions before accepting</Text></View><Switch accessibilityLabel="Allow assistant to suggest plans" disabled={busy} value={settings.canMakePlans} onValueChange={value => setSettings({ ...settings, canMakePlans: value })} trackColor={{ true: '#006868' }} /></View>
        <Action title={busy ? 'Please wait…' : 'Save permissions'} disabled={busy} onPress={() => { void save(); }} /></View>}
      <Text style={ui.name}>Suggested weekly plans</Text>
      {!plans.length && <View style={ui.card}><Text style={ui.body}>No suggested plans yet.</Text></View>}
      {plans.map(plan => <View key={plan.id} style={ui.card}><Text style={ui.name}>Week of {plan.weekStart}</Text><Text style={ui.body}>{plan.totalMinutes} planned minutes</Text>{!!plan.note && <Text style={ui.body}>{plan.note}</Text>}{plan.items.map(item => <View key={item.day}><Text style={ui.name}>{item.dayLabel} · {item.workoutType} · {item.minutes} min</Text>{!!item.details && <Text style={ui.body}>{item.details}</Text>}</View>)}<Action title="Accept plan" disabled={busy} onPress={() => { void decide(plan.id, true); }} /><Action title="Dismiss" disabled={busy} onPress={() => { void decide(plan.id, false); }} /></View>)}
    </>}
    <Action title="Refresh" disabled={busy || loading} onPress={() => setRevision(v => v + 1)} />
  </Page>;
}
