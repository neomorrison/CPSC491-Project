import { useEffect, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';

import {
  DAY_OPTIONS,
  EXPERIENCE_OPTIONS,
  ONBOARDING_STEPS,
  daysSummary,
  saveProblem,
  stepProblem,
  toggleDay,
} from '../lib/onboarding';
import type { OnboardingStep } from '../lib/onboarding';
import type { ProfileChanges } from '../lib/profile';

type Props = {
  displayName: string;
  experience: string;
  plannedDays: string[];
  onSave: (changes: ProfileChanges) => Promise<void>;
  onDone: () => void; // after the save went through
  onSkip: () => void;
};

const COPY: Record<OnboardingStep, { title: string; body: string }> = {
  name: {
    title: 'What should we call you?',
    body: 'This is the name on your Home screen and profile.',
  },
  experience: {
    title: 'How used to training are you?',
    body: 'Pick what fits you today. You can change it later in your profile.',
  },
  days: {
    title: 'Which days will you work out?',
    body: 'These days count toward your streak, and rest days never break it.',
  },
};

// Shown once after sign up. It fills the whole screen like the sign up form does.
export default function OnboardingScreen({
  displayName,
  experience,
  plannedDays,
  onSave,
  onDone,
  onSkip,
}: Props) {
  const [stepIndex, setStepIndex] = useState(0);
  const [draft, setDraft] = useState<ProfileChanges>({
    displayName,
    experience,
    plannedDays: [...plannedDays],
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // stops a fast double tap from saving twice
  const submitting = useRef(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const total = ONBOARDING_STEPS.length;
  const step = ONBOARDING_STEPS[stepIndex];
  const isLast = stepIndex === total - 1;

  // Start every step at the top, also on small phones
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [stepIndex]);

  function change(changes: Partial<ProfileChanges>) {
    setError('');
    setDraft(previous => ({ ...previous, ...changes }));
  }

  function goBack() {
    setError('');
    setStepIndex(index => Math.max(0, index - 1));
  }

  async function goNext() {
    if (submitting.current) return;

    const problem = stepProblem(step, draft);
    if (problem) {
      setError(problem);
      return;
    }

    setError('');

    if (!isLast) {
      setStepIndex(stepIndex + 1);
      return;
    }

    submitting.current = true;
    setSaving(true);

    try {
      await onSave({ ...draft, displayName: draft.displayName.trim() });
    } catch (caught) {
      // Stay on this step with every answer kept, so they can just tap again
      setError(saveProblem(caught));
      setSaving(false);
      submitting.current = false;
      return;
    }

    onDone();
  }

  return (
    <View style={styles.page}>
      {/* On iPhone the clock sits on the dark teal */}
      {Platform.OS === 'ios' && <StatusBar style="light" />}

      <KeyboardAvoidingView
        style={styles.frame}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <LinearGradient
            colors={['#006868', '#028A8A']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.hero}
          >
            <Text style={styles.brand}>Ascend</Text>

            <View style={styles.progress}>
              <Text accessibilityLiveRegion="polite" style={styles.progressText}>
                Step {stepIndex + 1} of {total}
              </Text>

              <View
                accessible
                accessibilityRole="progressbar"
                accessibilityLabel="Setup progress"
                aria-valuemin={0}
                aria-valuemax={total}
                aria-valuenow={stepIndex + 1}
                style={styles.segments}
              >
                {ONBOARDING_STEPS.map((name, index) => (
                  <View
                    key={name}
                    style={[styles.segment, index <= stepIndex && styles.segmentDone]}
                  />
                ))}
              </View>
            </View>
          </LinearGradient>

          <View style={styles.panel}>
            <View style={styles.heading}>
              <Text accessibilityRole="header" style={styles.title}>
                {COPY[step].title}
              </Text>
              <Text style={styles.body}>{COPY[step].body}</Text>
            </View>

            {step === 'name' && (
              <TextInput
                accessibilityLabel="Display name"
                placeholder="Enter your name"
                placeholderTextColor="#737373"
                value={draft.displayName}
                onChangeText={value => change({ displayName: value })}
                autoCapitalize="words"
                autoComplete="name"
                textContentType="name"
                maxLength={60}
                returnKeyType="next"
                onSubmitEditing={() => void goNext()}
                style={styles.input}
              />
            )}

            {step === 'experience' && (
              <View
                accessibilityRole="radiogroup"
                accessibilityLabel="Experience level"
                style={styles.options}
              >
                {EXPERIENCE_OPTIONS.map(option => {
                  const selected = draft.experience === option.value;

                  return (
                    <Pressable
                      key={option.value}
                      accessibilityRole="radio"
                      accessibilityLabel={`${option.value}. ${option.hint}`}
                      aria-checked={selected}
                      onPress={() => change({ experience: option.value })}
                      style={({ pressed }) => [
                        styles.option,
                        selected && styles.optionSelected,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={styles.radio}>
                        {selected && <View style={styles.radioDot} />}
                      </View>

                      <View style={styles.optionText}>
                        <Text style={styles.optionTitle}>{option.value}</Text>
                        <Text style={styles.optionHint}>{option.hint}</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {step === 'days' && (
              <>
                <View style={styles.days}>
                  {DAY_OPTIONS.map(day => {
                    const selected = draft.plannedDays.includes(day.value);

                    return (
                      <Pressable
                        key={day.value}
                        accessibilityRole="checkbox"
                        accessibilityLabel={day.name}
                        aria-checked={selected}
                        disabled={saving}
                        onPress={() =>
                          change({ plannedDays: toggleDay(draft.plannedDays, day.value) })
                        }
                        style={({ pressed }) => [
                          styles.day,
                          selected && styles.daySelected,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={[styles.dayText, selected && styles.dayTextSelected]}>
                          {day.label}
                        </Text>
                        <View style={[styles.dayDot, selected && styles.dayDotSelected]} />
                      </Pressable>
                    );
                  })}
                </View>

                <Text accessibilityLiveRegion="polite" style={styles.summary}>
                  {daysSummary(draft.plannedDays.length)}
                </Text>

                <View style={styles.bonus}>
                  <Text style={styles.bonusText}>Finish now and start with 25 XP.</Text>
                </View>
              </>
            )}

            {!!error && (
              <Text
                accessibilityRole="alert"
                accessibilityLiveRegion="polite"
                style={styles.error}
              >
                {error}
              </Text>
            )}

            <View style={styles.footer}>
              <View style={styles.buttons}>
                {stepIndex > 0 && (
                  <Pressable
                    accessibilityRole="button"
                    disabled={saving}
                    onPress={goBack}
                    style={({ pressed }) => [
                      styles.backButton,
                      (pressed || saving) && styles.pressed,
                    ]}
                  >
                    <Text style={styles.backText}>Back</Text>
                  </Pressable>
                )}

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    saving ? 'Saving' : isLast ? 'Start my journey' : 'Next'
                  }
                  aria-busy={saving}
                  disabled={saving}
                  onPress={() => void goNext()}
                  style={({ pressed }) => [
                    styles.nextButton,
                    (pressed || saving) && styles.pressed,
                  ]}
                >
                  {saving ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.nextText}>
                      {isLast ? 'Start my journey' : 'Next'}
                    </Text>
                  )}
                </Pressable>
              </View>

              <Pressable
                accessibilityRole="button"
                disabled={saving}
                onPress={onSkip}
                style={({ pressed }) => [styles.skip, pressed && styles.pressed]}
              >
                <Text style={styles.skipText}>Skip for now</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: '#F1F1F1',
  },
  // Phone width in a browser, full width on a phone, like the rest of the app
  frame: {
    flex: 1,
    width: '100%',
    maxWidth: Platform.OS === 'web' ? 390 : undefined,
    backgroundColor: '#FFFFFF',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },

  // The extra space at the bottom sits behind the curve of the white panel
  hero: {
    paddingTop: Platform.OS === 'ios' ? 64 : 32,
    paddingBottom: 60,
    paddingHorizontal: 24,
    gap: 24,
  },
  brand: {
    fontFamily: 'Inter_700Bold',
    fontSize: 30,
    color: '#FFFFFF',
  },
  progress: {
    gap: 8,
  },
  progressText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
    color: '#FFFFFF',
  },
  segments: {
    flexDirection: 'row',
    gap: 6,
  },
  segment: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  segmentDone: {
    backgroundColor: '#B7EFDE',
  },

  panel: {
    flexGrow: 1,
    marginTop: -32,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    backgroundColor: '#FFFFFF',
    paddingTop: 32,
    paddingBottom: 32,
    paddingHorizontal: 24,
    gap: 20,
  },
  heading: {
    gap: 8,
  },
  title: {
    fontFamily: 'Inter_700Bold',
    fontSize: 24,
    lineHeight: 30,
    color: '#203535',
  },
  body: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    lineHeight: 21,
    color: '#526666',
  },

  // 16px text also stops iPhone browsers from zooming in on the field
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: '#D4E7E7',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    fontFamily: 'Inter_400Regular',
    fontSize: 16,
    color: '#203535',
  },

  options: {
    gap: 12,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 68,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 1.5,
    borderColor: '#D4E7E7',
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
  },
  optionSelected: {
    borderColor: '#006868',
    backgroundColor: '#E6F8F2',
  },
  optionText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  optionTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
    color: '#203535',
  },
  optionHint: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    lineHeight: 17,
    color: '#526666',
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#006868',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  radioDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#006868',
  },

  // Seven in one row would be too narrow to tap, so they wrap to four and three
  days: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  day: {
    width: '22.5%',
    minHeight: 64,
    borderWidth: 1.5,
    borderColor: '#D4E7E7',
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  daySelected: {
    borderColor: '#006868',
    backgroundColor: '#006868',
  },
  dayText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    color: '#203535',
  },
  dayTextSelected: {
    color: '#FFFFFF',
  },
  dayDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#829494',
  },
  dayDotSelected: {
    borderColor: '#B7EFDE',
    backgroundColor: '#B7EFDE',
  },
  summary: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
    textAlign: 'center',
    color: '#526666',
  },
  bonus: {
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFECE1',
  },
  bonusText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
    textAlign: 'center',
    color: '#203535',
  },

  error: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
    lineHeight: 19,
    color: '#B42318',
  },

  // Keeps the buttons at the bottom of the screen when a step is short
  footer: {
    marginTop: 'auto',
    paddingTop: 8,
    gap: 4,
  },
  buttons: {
    flexDirection: 'row',
    gap: 12,
  },
  backButton: {
    minHeight: 50,
    paddingHorizontal: 22,
    borderWidth: 1,
    borderColor: '#006868',
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
    color: '#006868',
  },
  nextButton: {
    flex: 1,
    minHeight: 50,
    paddingHorizontal: 18,
    borderRadius: 25,
    backgroundColor: '#006868',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
    color: '#FFFFFF',
  },
  skip: {
    minHeight: 44,
    paddingHorizontal: 16,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
    color: '#526666',
    textDecorationLine: 'underline',
  },
  pressed: {
    opacity: 0.7,
  },
});
