import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { DEFAULT_HOME_LAYOUT, HOME_CARD_IDS, loadHomeLayout, saveHomeLayout } from '../lib/homeWidgets';
import type { HomeCardId, HomeLayout } from '../lib/homeWidgets';

const labels: Record<HomeCardId, string> = {
  workout: 'Today’s Workout',
  weekly_goal: 'Weekly Goal',
  level: 'Next Milestone',
  streak: 'Current Streak',
  xp: 'Total XP',
};

export default function HomeCustomizeButton({
  onChange,
}: {
  onChange: (layout: HomeLayout) => void;
}) {
  const [saved, setSaved] = useState(DEFAULT_HOME_LAYOUT);
  const [draft, setDraft] = useState(DEFAULT_HOME_LAYOUT);
  const [open, setOpen] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);

  useEffect(() => {
    let active = true;
    loadHomeLayout().then(layout => {
      if (!active) return;
      setSaved(layout);
      onChange(layout);
      setLoaded(true);
    }).catch(() => {
      if (active) setError('Could not load your layout. Reopen Customize Home to retry.');
    }).finally(() => {
      if (active) setInitializing(false);
    });
    return () => { active = false; };
  }, [onChange]);

  async function openEditor() {
    setDraft(saved);
    setOpen(true);
    if (loaded || pending.current) return;

    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const layout = await loadHomeLayout();
      setSaved(layout);
      setDraft(layout);
      onChange(layout);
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
      // Save the exact draft order when Done is tapped.
      await saveHomeLayout(draft);
      setSaved(draft);
      onChange(draft);
      setOpen(false);
    } catch {
      setError('Could not save your layout. Try again.');
    } finally {
      setBusy(false);
      pending.current = false;
    }
  }

  function moveCard(index: number, offset: number) {
    setDraft(current => {
      const nextIndex = index + offset;
      if (nextIndex < 0 || nextIndex >= current.cards.length) return current;
      const cards = [...current.cards];
      const [card] = cards.splice(index, 1);
      cards.splice(nextIndex, 0, card);
      return { ...current, cards };
    });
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
                        {/* List visible cards in their saved order, followed by hidden cards. */}
            <ScrollView style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled">
              {[...draft.cards, ...HOME_CARD_IDS.filter(id => !draft.cards.includes(id))].map(id => {
                const index = draft.cards.indexOf(id);
                const shown = index !== -1;
                const disabled = busy || !loaded;

                return (
                  <View key={id} style={styles.row}>
                    <Text style={[styles.label, styles.rowCopy]}>{labels[id]}</Text>
                    {shown && (
                      <>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Move ${labels[id]} up`}
                          disabled={disabled || index === 0}
                          style={[styles.chip, index === 0 && { opacity: 0.4 }]}
                          onPress={() => moveCard(index, -1)}
                        >
                          <Text style={styles.chipLabel}>↑</Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Move ${labels[id]} down`}
                          disabled={disabled || index === draft.cards.length - 1}
                          style={[styles.chip, index === draft.cards.length - 1 && { opacity: 0.4 }]}
                          onPress={() => moveCard(index, 1)}
                        >
                          <Text style={styles.chipLabel}>↓</Text>
                        </Pressable>
                      </>
                    )}
                    <Switch
                      accessibilityLabel={`Show ${labels[id]}`}
                      disabled={disabled}
                      value={shown}
                      trackColor={{ true: '#006868', false: '#B8BDBD' }}
                      onValueChange={show => setDraft(current => ({
                        ...current,
                        cards: show ? [...current.cards, id] : current.cards.filter(card => card !== id),
                      }))}
                    />
                  </View>
                );
              })}

              <View style={styles.row}>
                <Text style={styles.label}>Compact workout card</Text>
                <Switch
                  accessibilityLabel="Compact workout card"
                  disabled={busy || !loaded}
                  value={draft.workoutSize === 'compact'}
                  onValueChange={compact => setDraft(current => ({
                    ...current, workoutSize: compact ? 'compact' : 'original',
                  }))}
                />
              </View>

              <View style={styles.row}>
                <Text style={styles.label}>Weekly Goal ring</Text>
                <Switch
                  accessibilityLabel="Weekly Goal ring"
                  disabled={busy || !loaded}
                  value={draft.goalStyle === 'ring'}
                  onValueChange={ring => setDraft(current => ({
                    ...current, goalStyle: ring ? 'ring' : 'bar',
                  }))}
                />
              </View>

              <Pressable
                accessibilityRole="button"
                disabled={busy || !loaded}
                style={styles.button}
                onPress={() => setDraft(DEFAULT_HOME_LAYOUT)}
              >
                <Text style={styles.secondary}>Restore default</Text>
              </Pressable>
            </ScrollView>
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
