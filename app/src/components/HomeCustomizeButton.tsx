import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { loadHomeWidgets, saveHomeWidgets, WIDGET_IDS } from '../lib/homeWidgets';
import type { WidgetId } from '../lib/homeWidgets';

const labels: Record<WidgetId, string> = {
  weekly_goal: 'Weekly Goal',
  level: 'Next Milestone',
  streak: 'Current Streak',
};

const descriptions: Record<WidgetId, string> = {
  weekly_goal: 'Workouts completed toward your weekly target.',
  level: 'XP progress, current rank, and your next milestone.',
  streak: 'Your current and best workout streaks.',
};

const presets: { label: string; widgets: readonly WidgetId[] }[] = [
  { label: 'Default', widgets: WIDGET_IDS },
  { label: 'Goal focus', widgets: ['weekly_goal'] },
  { label: 'Minimal', widgets: [] },
];

export default function HomeCustomizeButton({
  onChange,
}: {
  onChange: (widgets: WidgetId[]) => void;
}) {
  const [saved, setSaved] = useState<WidgetId[]>([...WIDGET_IDS]);
  const [draft, setDraft] = useState<WidgetId[]>([...WIDGET_IDS]);
  const [previousDraft, setPreviousDraft] = useState<WidgetId[] | null>(null);
  const [open, setOpen] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);

  useEffect(() => {
    let active = true;
    loadHomeWidgets().then(widgets => {
      if (!active) return;
      setSaved(widgets);
      onChange(widgets);
      setLoaded(true);
    }).catch(() => {
      if (active) setError('Could not load your layout. Reopen Customize Home to retry.');
    }).finally(() => {
      if (active) setInitializing(false);
    });
    return () => { active = false; };
  }, [onChange]);

  async function openEditor() {
    setDraft([...saved]);
    setPreviousDraft(null);
    setOpen(true);
    if (loaded || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const widgets = await loadHomeWidgets();
      setSaved(widgets);
      setDraft(widgets);
      onChange(widgets);
      setLoaded(true);
    } catch {
      setError('Could not load your layout. Close and reopen to retry.');
    } finally {
      setBusy(false);
      pending.current = false;
    }
  }

  async function save() {
    if (!loaded || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      // Restore visible cards to their original positions.
      const widgets = WIDGET_IDS.filter(id => draft.includes(id));
      await saveHomeWidgets(widgets);
      setSaved(widgets);
      onChange(widgets);
      setOpen(false);
    } catch {
      setError('Could not save your layout. Try again.');
    } finally {
      setBusy(false);
      pending.current = false;
    }
  }

  function changeDraft(next: WidgetId[]) {
    setPreviousDraft(draft);
    setDraft(next);
  }

  function close() {
    if (!pending.current) {
      setOpen(false);
      setError('');
    }
  }

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Customize Home"
        disabled={initializing} accessibilityState={{ expanded: open, disabled: initializing }} onPress={() => { void openEditor(); }}>
        <Svg width={32} height={32} viewBox="0 0 41 41">
          <Defs><LinearGradient id="homeCustomizeRing" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#06C38B" />
            <Stop offset="100%" stopColor="#006868" />
          </LinearGradient></Defs>
          <Circle cx={20.5} cy={20.5} r={19} stroke="url(#homeCustomizeRing)" strokeWidth={3} fill="#B5EDDD" />
          <Path d="M12 15h17M12 20.5h17M12 26h17M17 13v4m7 1.5v4m-6 1.5v4"
            stroke="#006868" strokeWidth={1.8} strokeLinecap="round" />
        </Svg>
      </Pressable>
      <Modal transparent visible={open} animationType="fade" onRequestClose={close}>
        <View style={styles.backdrop}>
          <Pressable accessible={false} onPress={close} style={StyleSheet.absoluteFill} />
          <View accessibilityViewIsModal style={styles.popup}>
            <Text accessibilityRole="header" style={styles.title}>Customize Home</Text>
            <View style={styles.presets}>
              {presets.map(preset => {
                const selected = draft.length === preset.widgets.length &&
                  preset.widgets.every(id => draft.includes(id));
                return (
                  <Pressable key={preset.label} accessibilityRole="button"
                    accessibilityState={{ selected }} disabled={busy || !loaded}
                    onPress={() => changeDraft([...preset.widgets])}
                    style={[styles.chip, selected && styles.selectedChip]}>
                    <Text style={styles.chipLabel}>{preset.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            {WIDGET_IDS.map(id => (
              <View key={id} style={styles.row}>
                <View style={styles.rowCopy}>
                  <Text style={styles.label}>{labels[id]}</Text>
                  <Text style={styles.description}>{descriptions[id]}</Text>
                </View>
                <Switch accessibilityLabel={`Show ${labels[id]}`} disabled={busy || !loaded}
                  value={draft.includes(id)} trackColor={{ true: '#006868', false: '#B8BDBD' }}
                  onValueChange={show => changeDraft(
                    show ? [...draft.filter(widget => widget !== id), id] : draft.filter(widget => widget !== id)
                  )} />
              </View>
            ))}
            <View style={styles.row}>
              <Text style={styles.description}>{draft.length} of {WIDGET_IDS.length} optional cards shown</Text>
              {previousDraft && (
                <Pressable accessibilityRole="button" disabled={busy} style={styles.button}
                  onPress={() => { setDraft(previousDraft); setPreviousDraft(null); }}>
                  <Text style={styles.secondary}>Undo</Text>
                </Pressable>
              )}
            </View>
            {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
            <View style={styles.footer}>
              <Pressable accessibilityRole="button" disabled={busy} onPress={close} style={styles.button}>
                <Text style={styles.secondary}>Cancel</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={busy || !loaded}
                onPress={() => { void save(); }} style={[styles.button, styles.done, (busy || !loaded) && { opacity: 0.55 }]}>
                <Text style={styles.doneLabel}>{busy ? 'Please wait…' : 'Done'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20, backgroundColor: 'rgba(0,0,0,0.26)' },
  popup: { width: '100%', maxWidth: 360, padding: 20, gap: 8, borderRadius: 20, backgroundColor: '#FFFFFF' },
  title: { fontFamily: 'Inter_700Bold', fontSize: 20, color: '#494949', marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44 },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
  chip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 16, backgroundColor: '#F1F1F1' },
  selectedChip: { backgroundColor: '#B5EDDD' },
  chipLabel: { fontFamily: 'Inter_600SemiBold', fontSize: 12, color: '#004A4A' },
  rowCopy: { flex: 1, gap: 4, paddingVertical: 6 },
  description: { fontFamily: 'Inter_400Regular', fontSize: 12, color: '#595959' },
  label: { fontFamily: 'Inter_500Medium', fontSize: 14, color: '#494949' },
  footer: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 8 },
  button: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 18 },
  secondary: { fontFamily: 'Inter_600SemiBold', color: '#006868' },
  done: { backgroundColor: '#006868' },
  doneLabel: { fontFamily: 'Inter_600SemiBold', color: '#FFFFFF' },
  error: { fontSize: 13, color: '#A32929' },
});
