import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  changeGoalTarget,
  completedTabGoals,
  createGoal,
  deleteGoal,
  fetchCompletedGoals,
  fetchGoals,
  goalDoneLabel,
  GOAL_TYPES,
  isGoalDone,
  removeGoal,
  starterGoals,
} from '../lib/goals';
import type { Goal, GoalType, StarterGoal } from '../lib/goals';
import { fetchArchivedGoals } from '../lib/archivedGoals';
import type { ArchivedGoal } from '../lib/archivedGoals';
import { errorMessage } from '../lib/challenges';
import { Action, Page, ui } from '../components/AccountUI';

// New forms start empty instead of preselecting a goal.
function blankTargets(): Record<GoalType, string> {
  return {
    workouts_per_week: '',
    minutes_per_week: '',
    active_days_per_week: '',
    streak: '',
    total_workouts: '',
  };
}
type Tab = 'Active' | 'Completed' | 'Archived';
export default function GoalsScreen({ onBack, onChanged }: {
  onBack: () => void;
  onChanged: () => void; // a goal was made, changed or archived, so Home has to reload
}) {
  const [goals, setGoals] = useState<Goal[]>([]); // active ones only
  const [finished, setFinished] = useState<Goal[]>([]);
  const [archived, setArchived] = useState<ArchivedGoal[]>([]);
  const [tab, setTab] = useState<Tab>('Active');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  // Store an independent value for every goal input.
const [targets, setTargets] =
  useState<Record<GoalType, string>>(blankTargets);
  const [name, setName] = useState('');
  const [archiveId, setArchiveId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const pending = useRef(false);
  useEffect(() => {
    let active = true; setLoading(true); setError('');
    Promise.all([fetchGoals(), fetchCompletedGoals(), fetchArchivedGoals()]).then(([g, f, a]) => { if (active) { setGoals(g); setFinished(f); setArchived(a); } }).catch(e => { if (active) setError(errorMessage(e)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [revision]);
  function openForm(goal?: Goal) {
  const nextTargets = blankTargets();

  // Editing fills only the selected goal's input.
  if (goal) {
    nextTargets[goal.type] = String(goal.target);
  }

  setEditing(goal ?? null);
  setTargets(nextTargets);
  setName(goal?.name ?? '');
  setError('');
  setFormOpen(true);
}

// Tapping a suggestion fills its input, tapping it again clears it.
function toggleStarter(item: StarterGoal) {
  setError('');
  setTargets(previous => ({
    ...previous,
    [item.type]: previous[item.type] === String(item.target) ? '' : String(item.target),
  }));
}

async function save() {
  if (pending.current) return;

  const filled = GOAL_TYPES.filter(option =>
    (!editing || option.type === editing.type) &&
    targets[option.type].trim() !== ''
  );

  if (!filled.length) {
    setError('Enter at least one target.');
    return;
  }

  // Validate every input before creating any goals.
  for (const option of filled) {
    const text = targets[option.type].trim();
    const value = Number(text);

    if (
      !/^\d+$/.test(text) ||
      !Number.isSafeInteger(value) ||
      value < option.min ||
      value > option.max
    ) {
      setError(
        `${option.label}: enter a whole number from ` +
        `${option.min} to ${option.max}.`
      );
      return;
    }
  }

  pending.current = true;
  setBusy(true);
  setError('');

  let savedCount = 0;

  try {
    if (editing) {
      await changeGoalTarget(
        editing,
        Number(targets[editing.type].trim())
      );
    } else {
      // Check current saved goals before starting the batch.
      const currentGoals = await fetchGoals();
      const duplicate = filled.find(option =>
        currentGoals.some(goal => goal.type === option.type)
      );

      if (duplicate) {
        throw new Error(
          `You already have a ${duplicate.label} goal. ` +
          'Leave that field blank or edit the existing goal.'
        );
      }

      for (const option of filled) {
        await createGoal(
          option.type,
          Number(targets[option.type].trim()),
          name
        );

        savedCount += 1;

        // Clear successful fields so retrying saves only the rest.
        setTargets(previous => ({
          ...previous,
          [option.type]: '',
        }));
      }
    }

    setFormOpen(false);
    setTab('Active');
    setRevision(value => value + 1);
    onChanged();
  } catch (caught) {
    if (savedCount) {
      // Some were saved, so stop suggesting those types.
      fetchGoals().then(setGoals).catch(() => {});
      onChanged();
    }
    setError(
      savedCount
        ? `${savedCount} goal(s) saved. ` +
          `${errorMessage(caught)} Remaining targets are still filled in.`
        : errorMessage(caught)
    );
  } finally {
    pending.current = false;
    setBusy(false);
  }
}
  async function archive(id: string) {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError('');
    try { await removeGoal(id); setArchiveId(null); setRevision(v => v + 1); onChanged(); } catch (e) { setError(errorMessage(e)); } finally { pending.current = false; setBusy(false); }
  }
  async function deleteArchived(id: string) {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError('');
    try { await deleteGoal(id); setDeleteId(null); setRevision(v => v + 1); } catch (e) { setError(errorMessage(e)); } finally { pending.current = false; setBusy(false); }
  }
  function openTab(next: Tab) {
    setTab(next);
    setArchiveId(null);
    setDeleteId(null);
  }
  // Weekly goals go back to Active when the next week starts. Milestones the backend
  // finished stay in Completed. No XP is granted in this screen.
  const visible = tab === 'Completed'
    ? completedTabGoals(goals, finished)
    : goals.filter(goal => !isGoalDone(goal));
  const suggestions = starterGoals(goals);
  if (formOpen) {
  return (
    <Page
      title={editing ? 'Edit goal' : 'New Goal'}
      eyebrow="Set your target"
      onBack={() => {
        if (busy) return;
        setFormOpen(false);
        setError('');
        setRevision(value => value + 1);
      }}
    >
      <LinearGradient
        colors={['#FFC29E', '#F8BCE8']}
        style={ui.card}
      >
        <Text style={ui.name}>Your targets</Text>

        <Text style={ui.body}>
          Fill in the goals you want. Leave the others blank.
        </Text>

        {!editing && suggestions.length > 0 && (
          <View style={{ gap: 8 }}>
            <Text style={styles.suggestHint}>
              Not sure where to start? Tap one to fill it in.
            </Text>
            <View style={styles.suggestions}>
              {suggestions.map(item => {
                const selected = targets[item.type] === String(item.target);
                return (
                  <Pressable
                    key={item.type}
                    accessibilityRole="button"
                    accessibilityLabel={`Suggested goal: ${item.label}`}
                    accessibilityState={{ selected, disabled: busy }}
                    disabled={busy}
                    onPress={() => toggleStarter(item)}
                    style={[styles.choice, selected && styles.selected]}
                  >
                    <Text style={[styles.choiceText, selected && styles.selectedText]}>
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        {/* Each goal type has its own numeric input. */}
        {GOAL_TYPES
          .filter(option => !editing || option.type === editing.type)
          .map(option => (
            <View key={option.type} style={{ gap: 6 }}>
              <Text style={ui.name}>{option.label}</Text>

              <TextInput
                accessibilityLabel={option.label}
                value={targets[option.type]}
                onChangeText={value =>
                  setTargets(previous => ({
                    ...previous,
                    [option.type]: value,
                  }))
                }
                editable={!busy}
                keyboardType="number-pad"
                placeholder={`Enter ${option.unit}`}
                placeholderTextColor="#727272"
                style={ui.input}
              />

              <Text style={ui.body}>
                {option.min}–{option.max} {option.unit}
              </Text>
            </View>
          ))}

        {!editing && (
          <>
            <Text style={ui.name}>Goal name (optional)</Text>

            <TextInput
              accessibilityLabel="Goal name"
              value={name}
              onChangeText={setName}
              editable={!busy}
              maxLength={60}
              placeholder="My consistency goal"
              placeholderTextColor="#727272"
              style={ui.input}
            />
          </>
        )}

        <Text style={ui.body}>
          Each filled target creates a separate goal.
          Only qualifying workouts count.
        </Text>

        {!!error && (
          <Text accessibilityRole="alert" style={ui.error}>
            {error}
          </Text>
        )}

        <Action
          title={
            busy
              ? 'Saving…'
              : editing
                ? 'Save target'
                : 'Create goals'
          }
          disabled={busy}
          onPress={() => { void save(); }}
        />
      </LinearGradient>
    </Page>
  );
}

  return <Page title="Goals" 
  eyebrow="What you’re building" 
  onBack={onBack}>
    <LinearGradient colors={['#FFAA75', '#F3A7EF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.tabs}>
      {(['Active', 'Completed', 'Archived'] as const).map(item => <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: item === tab }} onPress={() => openTab(item)} style={[styles.tab, item === tab && styles.activeTab]}><Text style={ui.body}>{item}</Text></Pressable>)}
    </LinearGradient>
    {!!error && <><Text accessibilityRole="alert" style={ui.error}>{error}</Text><Action title="Retry" disabled={busy || loading} onPress={() => setRevision(v => v + 1)} /></>}
    {loading ? <ActivityIndicator color="#006868" /> : tab === 'Archived' ? <>
      {!archived.length && <View style={ui.card}><Text style={ui.body}>No archived goals yet.</Text></View>}
      {archived.map(goal => <View key={goal.id} style={ui.card}><Text style={ui.name}>{goal.name || goal.label}</Text><Text style={ui.body}>Target: {goal.target} · {goal.label}</Text><Text style={ui.body}>Archived</Text>
        {deleteId === goal.id
          ? <View style={{ gap: 8 }}><Text style={ui.body}>Delete this goal for good? You can't get it back, but the XP you earned from it stays.</Text><Action title="Delete for good" danger disabled={busy} onPress={() => { void deleteArchived(goal.id); }} /><Action title="Keep goal" disabled={busy} onPress={() => setDeleteId(null)} /></View>
          : <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${goal.name || goal.label}`} disabled={busy} onPress={() => setDeleteId(goal.id)} style={[styles.textAction, styles.deleteAction]}><Text style={[styles.actionText, styles.deleteText]}>Delete</Text></Pressable>}
      </View>)}
    </> : <>
      {!visible.length && <View style={ui.card}><Text style={ui.body}>{tab === 'Completed' ? 'Completed goals will appear here.' : 'Create a goal to get started.'}</Text></View>}
      {visible.map(goal => {
        const percent = Math.max(0, Math.min(100, Math.round(goal.progress / goal.target * 100)));
        return <View key={goal.id} style={ui.card}>
          <Text style={ui.name}>{goal.name || goal.label}</Text>
          <View style={[ui.row, { justifyContent: 'space-between' }]}><Text style={ui.body}>{goal.progress} of {goal.target}{goal.weekly ? ' this week' : ''}</Text><Text style={ui.body}>{percent}%</Text></View>
          <View accessibilityRole="progressbar" accessibilityLabel={goal.name || goal.label} accessibilityValue={{ min: 0, max: 100, now: percent }} style={styles.track}><View style={[styles.fill, { width: `${percent}%` }]} /></View>
          {isGoalDone(goal) && <Text style={styles.doneText}>{goalDoneLabel(goal)}</Text>}
          <View style={ui.row}>{!goal.finished && <Pressable accessibilityRole="button" disabled={busy} onPress={() => openForm(goal)} style={styles.textAction}><Text style={styles.actionText}>Edit target</Text></Pressable>}<Pressable accessibilityRole="button" disabled={busy} onPress={() => setArchiveId(goal.id)} style={styles.textAction}><Text style={styles.actionText}>Archive</Text></Pressable></View>
          {archiveId === goal.id && <View style={{ gap: 8 }}><Text style={ui.body}>Archive this goal? Its saved XP history is preserved.</Text><Action title="Confirm archive" disabled={busy} onPress={() => { void archive(goal.id); }} /><Action title="Cancel" disabled={busy} onPress={() => setArchiveId(null)} /></View>}
        </View>;
      })}
    </>}
    <Action title="New goal" disabled={busy || loading} onPress={() => openForm()} />
  </Page>;
}
const styles = StyleSheet.create({ tabs: { flexDirection: 'row', borderRadius: 22, padding: 3, gap: 3 }, tab: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 20 }, activeTab: { backgroundColor: '#FFFFFF' }, suggestHint: { color: '#494949', fontFamily: 'Inter_500Medium', fontSize: 12, lineHeight: 18 }, suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, choice: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 16, backgroundColor: '#FFFFFF' }, selected: { backgroundColor: '#006868' }, choiceText: { color: '#006868', fontFamily: 'Inter_600SemiBold', fontSize: 12 }, selectedText: { color: '#FFFFFF' }, doneText: { color: '#006868', fontFamily: 'Inter_600SemiBold', fontSize: 12, lineHeight: 18 }, track: { height: 8, borderRadius: 4, backgroundColor: '#D9D9D9', overflow: 'hidden' }, fill: { height: '100%', borderRadius: 4, backgroundColor: '#B5F329' }, textAction: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }, actionText: { color: '#006868', fontFamily: 'Inter_600SemiBold', fontSize: 12 }, deleteAction: { alignSelf: 'flex-start' }, deleteText: { color: '#B42318' } });
