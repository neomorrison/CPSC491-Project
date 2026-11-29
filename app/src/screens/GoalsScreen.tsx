import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { changeGoalTarget, createGoal, fetchGoals, GOAL_TYPES, removeGoal } from '../lib/goals';
import type { Goal, GoalType } from '../lib/goals';
import { fetchArchivedGoals } from '../lib/archivedGoals';
import type { ArchivedGoal } from '../lib/archivedGoals';
import { errorMessage } from '../lib/challenges';
import { Action, Page, ui } from '../components/AccountUI';

type Tab = 'Active' | 'Completed' | 'Archived';
export default function GoalsScreen({ onBack }: { onBack: () => void }) {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [archived, setArchived] = useState<ArchivedGoal[]>([]);
  const [tab, setTab] = useState<Tab>('Active');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [type, setType] = useState<GoalType>('workouts_per_week');
  const [target, setTarget] = useState('4');
  const [name, setName] = useState('');
  const [archiveId, setArchiveId] = useState<string | null>(null);
  const pending = useRef(false);
  const info = GOAL_TYPES.find(item => item.type === type) ?? GOAL_TYPES[0];
  useEffect(() => {
    let active = true; setLoading(true); setError('');
    Promise.all([fetchGoals(), fetchArchivedGoals()]).then(([g, a]) => { if (active) { setGoals(g); setArchived(a); } }).catch(e => { if (active) setError(errorMessage(e)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [revision]);
  function openForm(goal?: Goal) {
    setEditing(goal ?? null); setType(goal?.type ?? 'workouts_per_week'); setTarget(String(goal?.target ?? 4)); setName(goal?.name ?? ''); setError(''); setFormOpen(true);
  }
  async function save() {
    if (pending.current) return;
    const trimmed = target.trim(); const value = Number(trimmed);
    if (!/^\d+$/.test(trimmed) || !Number.isSafeInteger(value) || value < info.min || value > info.max) { setError(`Enter a whole number from ${info.min} to ${info.max}.`); return; }
    pending.current = true; setBusy(true); setError('');
    try {
      if (editing) await changeGoalTarget(editing, value);
      else await createGoal(type, value, name);
      setFormOpen(false); setRevision(v => v + 1);
    } catch (e) { setError(errorMessage(e)); } finally { pending.current = false; setBusy(false); }
  }
  async function archive(id: string) {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError('');
    try { await removeGoal(id); setArchiveId(null); setRevision(v => v + 1); } catch (e) { setError(errorMessage(e)); } finally { pending.current = false; setBusy(false); }
  }
  // Completed is derived from saved progress. Weekly goals return to Active
  // when the backend starts the next week; no XP is granted in this screen.
  const isDone = (goal: Goal) => goal.doneThisWeek || goal.progress >= goal.target;
  const visible = goals.filter(goal => tab === 'Completed' ? isDone(goal) : !isDone(goal));
  if (formOpen) return <Page title={editing ? 'Edit goal' : 'New Goal'} eyebrow="Set your target" onBack={() => { if (!busy) { setFormOpen(false); setError(''); } }}>
    <LinearGradient colors={['#FFC29E', '#F8BCE8']} style={ui.card}>
      <Text style={ui.name}>Goal type</Text>
      {GOAL_TYPES.map(option => <Pressable key={option.type} accessibilityRole="button" accessibilityState={{ selected: type === option.type }} disabled={busy || !!editing} onPress={() => { setType(option.type); setTarget(String(option.min)); }} style={[styles.choice, type === option.type && styles.selected]}><Text style={ui.body}>{option.label}</Text></Pressable>)}
      {!editing && <><Text style={ui.name}>Goal name (optional)</Text><TextInput accessibilityLabel="Goal name" value={name} onChangeText={setName} editable={!busy} maxLength={60} placeholder="My consistency goal" placeholderTextColor="#727272" style={ui.input} /></>}
      <Text style={ui.name}>{info.weekly ? 'Weekly target' : 'Target'}</Text>
      <TextInput accessibilityLabel="Goal target" value={target} onChangeText={setTarget} editable={!busy} keyboardType="number-pad" style={ui.input} />
      <Text style={ui.body}>{info.min}–{info.max} {info.unit}. Only qualifying workouts count.</Text>
      {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
      <Action title={busy ? 'Saving…' : editing ? 'Save target' : 'Create goal'} disabled={busy} onPress={() => { void save(); }} />
    </LinearGradient>
  </Page>;
  return <Page title="Goals" eyebrow="What you’re building" onBack={onBack}>
    <LinearGradient colors={['#FFAA75', '#F3A7EF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.tabs}>
      {(['Active', 'Completed', 'Archived'] as const).map(item => <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: item === tab }} onPress={() => setTab(item)} style={[styles.tab, item === tab && styles.activeTab]}><Text style={ui.body}>{item}</Text></Pressable>)}
    </LinearGradient>
    {!!error && <><Text accessibilityRole="alert" style={ui.error}>{error}</Text><Action title="Retry" disabled={busy || loading} onPress={() => setRevision(v => v + 1)} /></>}
    {loading ? <ActivityIndicator color="#006868" /> : tab === 'Archived' ? <>
      {!archived.length && <View style={ui.card}><Text style={ui.body}>No archived goals yet.</Text></View>}
      {archived.map(goal => <View key={goal.id} style={ui.card}><Text style={ui.name}>{goal.name || goal.label}</Text><Text style={ui.body}>Target: {goal.target} · {goal.label}</Text><Text style={ui.body}>Archived</Text></View>)}
    </> : <>
      {!visible.length && <View style={ui.card}><Text style={ui.body}>{tab === 'Completed' ? 'Completed goals will appear here.' : 'Create a goal to get started.'}</Text></View>}
      {visible.map(goal => {
        const percent = Math.max(0, Math.min(100, Math.round(goal.progress / goal.target * 100)));
        return <View key={goal.id} style={ui.card}>
          <Text style={ui.name}>{goal.name || goal.label}</Text>
          <View style={[ui.row, { justifyContent: 'space-between' }]}><Text style={ui.body}>{goal.progress} of {goal.target}{goal.weekly ? ' this week' : ''}</Text><Text style={ui.body}>{percent}%</Text></View>
          <View accessibilityRole="progressbar" accessibilityLabel={goal.name || goal.label} accessibilityValue={{ min: 0, max: 100, now: percent }} style={styles.track}><View style={[styles.fill, { width: `${percent}%` }]} /></View>
          {isDone(goal) && <Text style={ui.body}>{goal.weekly ? 'Completed this week' : 'Completed'}</Text>}
          <View style={ui.row}><Pressable accessibilityRole="button" disabled={busy} onPress={() => openForm(goal)} style={styles.textAction}><Text style={styles.actionText}>Edit target</Text></Pressable><Pressable accessibilityRole="button" disabled={busy} onPress={() => setArchiveId(goal.id)} style={styles.textAction}><Text style={styles.actionText}>Archive</Text></Pressable></View>
          {archiveId === goal.id && <View style={{ gap: 8 }}><Text style={ui.body}>Archive this goal? Its saved XP history is preserved.</Text><Action title="Confirm archive" disabled={busy} onPress={() => { void archive(goal.id); }} /><Action title="Cancel" disabled={busy} onPress={() => setArchiveId(null)} /></View>}
        </View>;
      })}
    </>}
    <Action title="New goal" disabled={busy || loading} onPress={() => openForm()} />
  </Page>;
}
const styles = StyleSheet.create({ tabs: { flexDirection: 'row', borderRadius: 22, padding: 3, gap: 3 }, tab: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 20 }, activeTab: { backgroundColor: '#FFFFFF' }, choice: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 16, backgroundColor: '#FFFFFF' }, selected: { backgroundColor: '#FF72BE', borderWidth: 1, borderColor: '#B9337C' }, track: { height: 8, borderRadius: 4, backgroundColor: '#D9D9D9', overflow: 'hidden' }, fill: { height: '100%', borderRadius: 4, backgroundColor: '#B5F329' }, textAction: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }, actionText: { color: '#006868', fontFamily: 'Inter_600SemiBold', fontSize: 12 } });
