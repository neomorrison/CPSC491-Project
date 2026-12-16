import { useEffect, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import ProfileCard from '../components/ProfileCard';
import ProfileExtras from '../components/ProfileExtras';
import AppearanceScreen from './AppearanceScreen';
import { getProfileTheme, PROFILE_THEMES } from '../theme/profileThemes';
import { AVATAR_LEVELS, FRAME_LEVELS } from '../theme/profileRewards';
import ProfileIdentity from '../components/ProfileIdentity';
import { fetchAppearance } from '../lib/appearance';
import { supabase } from '../lib/supabase';
// New screens use the existing backend services.
import SettingsScreen from './SettingsScreen';
import GoalsScreen from './GoalsScreen';
import AiConnectionsScreen from './AiConnectionsScreen';
import { fetchGoals } from '../lib/goals';
import { fetchAiSettings } from '../lib/ai';
import { aiAccessLabel } from '../lib/profile';
import type { AppearanceData } from '../lib/appearance';
import {
  fetchWorkoutLabels,
  isWorkoutRestDay,
  saveWorkoutLabels,
  WORKOUT_PLAN_DAYS,
} from '../lib/plans';
import type { WorkoutLabels } from '../lib/plans';

export type ProfileEdits = {
  displayName: string;
  experience: string;
  plannedDays: string[];
};

type ProfileScreenProps = {
  displayName: string;
  experience: string;
  plannedDays: string[];
  rank: string;
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  themeId: string; 
  onThemeSaved: (theme: string) => void; 
  onOpenAchievements: () => void;
  latestMedals?: { id: string; name: string }[];
  activeGoals?: number;
  onSaveProfile: (changes: ProfileEdits) => Promise<void>;
  onGoalsChanged: () => void;
  onWorkoutPlanSaved: () => void;
};


const days = [
  { value: 'sun', label: 'Sun' },
  { value: 'mon', label: 'Mon' },
  { value: 'tue', label: 'Tue' },
  { value: 'wed', label: 'Wed' },
  { value: 'thu', label: 'Thu' },
  { value: 'fri', label: 'Fri' },
  { value: 'sat', label: 'Sat' },
];

const experiences = [
  'Beginner',
  'Intermediate',
  'Advanced',
];

export default function ProfileScreen({
  displayName,
  experience,
  plannedDays,
  rank,
  level,
  xpIntoLevel,
  xpForNextLevel,
  onSaveProfile,
  onGoalsChanged,
  themeId,
  onThemeSaved, 
  onOpenAchievements,
  latestMedals,
  activeGoals,
  onWorkoutPlanSaved,
}: ProfileScreenProps) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  // which Appearance tab to open on. null = closed
  const [appearanceTab, setAppearanceTab] = useState<'Themes' | 'Avatars' | null>(null);
  const [profileSection, setProfileSection] =
  useState<'Settings' | 'Goals' | 'AI connections' | 'Workout Plan' | null>(null);

const [aiReturnToSettings, setAiReturnToSettings] =
  useState(false);

const [goalCount, setGoalCount] =
  useState<number | undefined>(activeGoals);

// Refresh the Profile count when returning from Goals.
useEffect(() => {
  if (profileSection !== null) return;

  let active = true;

  fetchGoals()
    .then(goals => {
      if (active) setGoalCount(goals.length);
    })
    .catch(() => {
      // Preserve the last known count if this refresh fails.
    });

  return () => {
    active = false;
  };
}, [profileSection]);

// What assistants may do right now. Read again after a visit to AI connections.
const [aiAccess, setAiAccess] = useState<string | undefined>();

useEffect(() => {
  if (profileSection !== null) return;

  let active = true;
  setAiAccess(undefined);

  fetchAiSettings()
    .then(settings => {
      if (active) setAiAccess(aiAccessLabel(settings));
    })
    .catch(() => {
      // The row keeps its neutral text, so it never claims something we couldn't check.
    });

  return () => {
    active = false;
  };
}, [profileSection]);

  const [equippedAppearance, setEquippedAppearance] =
  useState<AppearanceData | null>(null);

  const [appearanceRevision, setAppearanceRevision] = useState(0);
  const [appearanceError, setAppearanceError] = useState('');

    useEffect(() => {
      let active = true;

    setAppearanceError('');

    fetchAppearance()
      .then(result => {
        if (active) setEquippedAppearance(result);
    })
    .catch((error: unknown) => {
      if (!active) return;

      setAppearanceError(
        error instanceof Error
          ? error.message
          : 'Unable to load your equipped appearance.'
      );
    });

  return () => {
    active = false;
  };
}, [appearanceRevision]);
  // Draft values are separate from the saved profile.
  const [draft, setDraft] = useState<ProfileEdits>({
    displayName,
    experience,
    plannedDays: [...plannedDays],
  });

  function openEditor() {
    // Always begin with the latest saved values.
    setDraft({
      displayName,
      experience,
      plannedDays: [...plannedDays],
    });
    setSaveError('');
    setEditing(true);
  }

  function toggleDay(day: string) {
    setDraft(previous => ({
      ...previous,
      plannedDays: previous.plannedDays.includes(day)
        ? previous.plannedDays.filter(item => item !== day)
        : [...previous.plannedDays, day],
    }));
  }

  async function saveChanges() {
  if (saving) return;

  const name = draft.displayName.trim();

  if (!name || name.length > 60) {
    setSaveError('Enter a display name containing 1–60 characters.');
    return;
  }

  if (!draft.experience) {
    setSaveError('Choose an experience level.');
    return;
  }

  setSaving(true);
  setSaveError('');

  try {
    await onSaveProfile({
      ...draft,
      displayName: name,
      plannedDays: [...draft.plannedDays],
    });

    setEditing(false);
  } catch (error) {
    setSaveError(
      error instanceof Error
        ? error.message
        : 'Unable to save your profile. Please try again.'
    );
  } finally {
    setSaving(false);
  }
}

  const initials = draft.displayName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(word => word.charAt(0))
    .join('')
    .toUpperCase();

    // Keep these destinations inside Profile's existing navigation.
if (profileSection === 'Settings') {
  return (
    <SettingsScreen
      onBack={() => setProfileSection(null)}
      onEditProfile={() => {
        setProfileSection(null);
        openEditor();
      }}
      onAiConnections={() => {
        setAiReturnToSettings(true);
        setProfileSection('AI connections');
      }}
    />
  );
}

if (profileSection === 'Workout Plan') {
  return (
    <WorkoutPlanEditor
      plannedDays={plannedDays}
      onBack={() => setProfileSection(null)}
      onSaved={onWorkoutPlanSaved}
    />
  );
}

if (profileSection === 'Goals') {
  return (
    <GoalsScreen onBack={() => setProfileSection(null)} onChanged={onGoalsChanged} />
  );
}

if (profileSection === 'AI connections') {
  return (
    <AiConnectionsScreen
      onPlanAccepted={onWorkoutPlanSaved}
      onBack={() =>
        setProfileSection(
          aiReturnToSettings ? 'Settings' : null
        )
      }
    />
  );
}

    if (appearanceTab) {
  return (
    <AppearanceScreen
      displayName={displayName}
      initialTab={appearanceTab}
      onBack={() => setAppearanceTab(null)}
      onThemeSaved={theme => {
      onThemeSaved(theme);
      setAppearanceRevision(value => value + 1);
}}
    />
  );
}

  if (editing) {
    return (
      <View style={styles.screen}>
        <Pressable
      accessibilityRole="button"
      onPress={() => setEditing(false)}
      disabled={saving}
      style={styles.backButton}
    >
   <Text style={styles.backText}>← Profile</Text>
   </Pressable>

        <View style={styles.heading}>
          <Text style={styles.eyebrow}>Personalize</Text>
          <Text style={styles.title}>Edit Profile</Text>
        </View>

        <LinearGradient
          colors={getProfileTheme(themeId).colors}
          locations={getProfileTheme(themeId).locations}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={styles.editCard}
        >
          <View style={styles.avatarRow}>
            {equippedAppearance ? (
          <ProfileIdentity
             displayName={draft.displayName}
             avatarId={equippedAppearance.avatarId}
             frameId={equippedAppearance.frameId}
             size={76}
        />
) : (
  <View style={styles.avatar}>
    <Text style={styles.initials}>{initials || '?'}</Text>
  </View>
)}

            <Pressable
              accessibilityRole="button"
              disabled={saving}
              // The form stays open underneath with its draft, so going back loses nothing.
              onPress={() => setAppearanceTab('Avatars')}
              style={styles.avatarButton}
            >
              <Text style={styles.buttonText}>
                Change avatar
              </Text>
            </Pressable>
          </View>

          <View style={styles.field}>
            <Text style={styles.fieldLabel}>Display name</Text>

            <TextInput
              accessibilityLabel="Display name"
              placeholder="Enter your display name"
              placeholderTextColor="#737373"
              value={draft.displayName}
              onChangeText={value =>
                setDraft(previous => ({
                  ...previous,
                  displayName: value,
                }))
              }
              maxLength={60}
              style={styles.input}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.fieldLabel}>
              Experience Level
            </Text>

            <View style={styles.experienceRow}>
              {experiences.map(option => (
                <Pressable
                  key={option}
                  accessibilityRole="button"
                  accessibilityState={{
                    selected: draft.experience === option,
                  }}
                  onPress={() =>
                    setDraft(previous => ({
                      ...previous,
                      experience: option,
                    }))
                  }
                  style={[
                    styles.experienceButton,
                    draft.experience === option &&
                      styles.selectedExperience,
                  ]}
                >
                  <Text style={styles.choiceText}>
                    {option}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.field}>
            <Text style={styles.fieldLabel}>
              Planned workout weekdays
            </Text>

            <View style={styles.daysRow}>
              {days.map(day => {
                const selected =
                  draft.plannedDays.includes(day.value);

                return (
                  <Pressable
                    key={day.value}
                    accessibilityRole="button"
                    accessibilityLabel={day.label}
                    accessibilityState={{ selected }}
                    onPress={() => toggleDay(day.value)}
                    style={styles.dayButton}
                  >
                    <Text style={styles.dayText}>
                      {day.label}
                    </Text>

                    <View
                      style={[
                        styles.dayDot,
                        selected && styles.selectedDot,
                      ]}
                    />
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.helper}>
              Planned days determine streak status
            </Text>
          </View>

          {!!saveError && (
  <Text
    accessibilityRole="alert"
    style={{ color: '#FFFFFF', fontSize: 12 }}
  >
    {saveError}
  </Text>
)}

<Pressable
  accessibilityRole="button"
  onPress={saveChanges}
  disabled={saving}
  style={({ pressed }) => [
    styles.saveButton,
    (pressed || saving) && styles.pressed,
  ]}
>
    <Text style={[styles.buttonText, { color: '#F1F1F1' }]}>
    {saving ? 'Saving…' : 'Save Changes'}
  </Text>
</Pressable>
        </LinearGradient>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.heading}>
        <Text style={styles.eyebrow}>Your Space</Text>
        <Text style={styles.title}>Profile</Text>
      </View>
      
      {!!appearanceError && (
        <Text accessibilityRole="alert" style={styles.backText}>
           {appearanceError}
        </Text>
      )}


       <ProfileCard
           displayName={displayName}
           rank={rank}
           level={level}
           xpIntoLevel={xpIntoLevel}
           xpForNextLevel={xpForNextLevel}
           onEditProfile={openEditor}
           themeId={themeId}

           avatar={
             equippedAppearance ? (
        <ProfileIdentity
           displayName={displayName}
           avatarId={equippedAppearance.avatarId}
           frameId={equippedAppearance.frameId}
    />
  ) : undefined
}
        />

      <ProfileExtras
      availableUnlocks={[
          ...PROFILE_THEMES.map(theme => theme.minimumLevel),
          ...Object.values(AVATAR_LEVELS),
          ...Object.values(FRAME_LEVELS),
          ].filter(minimumLevel => level >= minimumLevel).length}
         medals={latestMedals}
         activeGoals={goalCount}
         aiAccess={aiAccess}
         onOpen={destination => {
           if (destination === 'Appearance') {
             setAppearanceTab('Themes');
             return;
           }

          if (destination === 'Achievements') {
             onOpenAchievements();
             return;
          }

          // Open the new Profile destinations.
           if (
               destination === 'Goals' ||
               destination === 'Workout Plan' ||
               destination === 'Settings' ||
               destination === 'AI connections'
              ) {
                 setAiReturnToSettings(false);
                 setProfileSection(destination);
                }
        }}
      />

      {/* AuthGate notices the sign out and goes back to the log in screen */}
      <Pressable
        accessibilityRole="button"
        onPress={() => supabase.auth.signOut({ scope: 'local' })}
        style={({ pressed }) => [styles.logOutButton, pressed && styles.pressed]}
      >
        <Text style={styles.logOutText}>Log out</Text>
      </Pressable>
    </View>
  );
}

const workoutDayNames = [
  'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
];
// Badge colors in Monday-to-Sunday order.
const workoutDayColors = [
  ['#FFAA75', '#EF6006'],
  ['#06C38B', '#028A8A'],
  ['#FFE7FC', '#FF72BE'],
  ['#CEFF32', '#A3FBA4'],
  ['#B7EFDE', '#06C38B'],
  ['#FFAA75', '#EF6006'],
  ['#FFC3E0', '#F3A7EF'],
] as const;

function WorkoutPlanEditor({
  plannedDays,
  onBack,
  onSaved,
}: {
  plannedDays: string[];
  onBack: () => void;
  onSaved: () => void;
}) {
  const [labels, setLabels] = useState<WorkoutLabels | null>(null);
  const [error, setError] = useState('');
  // Disable editing while the workout label is being saved.
  const [saving, setSaving] = useState(false);
  // Keep unsaved input separate so Cancel preserves the saved card.
  const [editingDay, setEditingDay] = useState<keyof WorkoutLabels | null>(null);
  const [draftLabel, setDraftLabel] = useState('');
  const [draftMinutes, setDraftMinutes] = useState('');

  useEffect(() => {
    let active = true;
    fetchWorkoutLabels()
      .then(result => {
        if (active) setLabels(result);
      })
      .catch((error: unknown) => {
        // Supabase can return an object with a message instead of an Error instance.
        const message =
          error && typeof error === 'object' &&
          'message' in error && typeof error.message === 'string'
            ? error.message
            : 'Go back and try again.';

        if (active) setError(`Could not load your plan. ${message}`);
      });

    return () => { active = false; };
  }, []);

      async function savePlan() {
    if (!labels || !editingDay || saving) return;

    // Save durations in minutes and remove the entry when its name is cleared.
    const name = draftLabel.trim();
    const duration = draftMinutes.trim();
    let minutes: number | undefined;

    if (!isWorkoutRestDay(name) && duration) {
      minutes = Number(duration);
      if (!/^\d+$/.test(duration) || minutes < 1 || minutes > 1440) {
        setError('Enter a duration from 1 to 1,440 minutes, or leave it blank.');
        return;
      }
    }

    const nextLabels = { ...labels };
    if (name) {
      nextLabels[editingDay] = { name, minutes };
    } else {
      delete nextLabels[editingDay];
    }

    setSaving(true);
    setError('');

    try {
      await saveWorkoutLabels(nextLabels);
    } catch (error) {
      const message =
        error && typeof error === 'object' &&
        'message' in error && typeof error.message === 'string'
          ? error.message
          : 'Could not save your plan. Try again.';
      setError(message);
      return;
    } finally {
      setSaving(false);
    }

    setLabels(nextLabels);
    setEditingDay(null);
    onSaved(); // Refresh Home after the save succeeds.
  }

  function closeDayEditor() {
    setError('');
    setEditingDay(null);
  }

  return (
    <View style={styles.screen}>
      <Pressable accessibilityRole="button" style={styles.backButton} onPress={onBack} disabled={saving}>
        <Text style={styles.backText}>‹ Back to Profile</Text>
      </Pressable>

      <Text style={styles.title}>Workout Plan</Text>
      <Text style={styles.backText}>Tap + beside a day to edit your weekly routine.</Text>
      {!!error && <Text accessibilityRole="alert" style={styles.backText}>{error}</Text>}
      {!labels && !error && <Text style={styles.backText}>Loading your plan…</Text>}

      {labels && (
        <View style={styles.planList}>
          {WORKOUT_PLAN_DAYS.map((day, index) => {
            const dayName = workoutDayNames[index];
            const entry = labels[day];
            const isRestDay = isWorkoutRestDay(entry?.name);
            const isEditing = editingDay === day;
            const [fill, border] = workoutDayColors[index];
            const minutes = entry?.minutes;
            const hours = Math.floor((minutes ?? 0) / 60);
            const remainder = (minutes ?? 0) % 60;
            const durationText = hours
              ? `${hours} hr${remainder ? ` ${remainder} min` : ''}`
              : `${remainder} min`;

            return (
              <View key={day} style={styles.field}>
                <View style={styles.planRow}>
                  <View style={[styles.planDayBadge, { backgroundColor: fill, borderColor: border }]}>
                    <Text style={styles.planDayText}>{dayName.slice(0, 3)}</Text>
                  </View>
                  <View style={styles.planRowCopy}>
                    <Text style={styles.planRowTitle}>{isRestDay ? 'Rest Day' : entry?.name}</Text>
                    {isRestDay ? (
                      <Text style={styles.planRowSubtitle}>Reset & recharge</Text>
                    ) : minutes !== undefined && (
                      <Text style={styles.planRowSubtitle}>{durationText}</Text>
                    )}
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${isEditing ? 'Close editor for' : 'Edit'} ${dayName}`}
                    accessibilityState={{ expanded: isEditing }}
                    disabled={saving}
                    style={styles.planAdd}
                    onPress={() => {
                      if (isEditing) {
                        closeDayEditor();
                        return;
                      }
                      setError('');
                      setEditingDay(day);
                      setDraftLabel(entry?.name ?? '');
                      setDraftMinutes(minutes === undefined ? '' : String(minutes));
                    }}
                  >
                    <Text style={styles.planAddText}>{isEditing ? '−' : '+'}</Text>
                  </Pressable>
                </View>

                {isEditing && (
                  <View style={styles.planEditor}>
                    <Text style={styles.backText}>
                      {dayName}{plannedDays.includes(day) ? ' · Preferred day' : ''}
                    </Text>
                    <TextInput
                      accessibilityLabel={`${dayName} workout name`}
                      style={styles.input}
                      placeholder="e.g. Lower Body"
                      value={draftLabel}
                      maxLength={40}
                      editable={!saving}
                      onChangeText={setDraftLabel}
                    />

                    {/* Rest days have no duration. */}
                    {!isWorkoutRestDay(draftLabel) && (
                      <>
                        <Text style={styles.backText}>Duration in minutes · optional</Text>
                        <TextInput
                          accessibilityLabel="Optional duration in minutes"
                          style={styles.input}
                          placeholder="e.g. 45"
                          keyboardType="number-pad"
                          value={draftMinutes}
                          maxLength={4}
                          editable={!saving}
                          onChangeText={setDraftMinutes}
                        />
                      </>
                    )}

                    <View style={styles.planEditorActions}>
                      <Pressable
                        accessibilityRole="button"
                        style={styles.backButton}
                        disabled={saving}
                        onPress={closeDayEditor}
                      >
                        <Text style={styles.backText}>Cancel</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        style={styles.planSaveButton}
                        disabled={saving}
                        onPress={savePlan}
                      >
                        <View style={styles.planSavePill}>
                          <Text style={styles.planSaveText}>{saving ? 'Saving…' : 'Save'}</Text>
                        </View>
                      </Pressable>
                    </View>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
    // Match the saved-plan mockup with one white card per weekday.
  planList: {
    gap: 14,
    paddingBottom: 12,
  },
  planRow: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingLeft: 10,
    paddingRight: 4,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
  },
  planDayBadge: {
    width: 40,
    height: 36,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planDayText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
    color: '#454545',
  },
  planRowCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  planRowTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
    color: '#111111',
  },
  planRowSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: '#727272',
  },
  planAdd: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planAddText: {
    fontSize: 18,
    color: '#111111',
  },
  planEditor: {
    gap: 8,
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#FFE7F2',
  },
  planEditorActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 12,
  },
    // Compact pill inside a larger tap area.
  planSaveButton: {
    minHeight: 44,
    justifyContent: 'center',
  },
  planSavePill: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
    backgroundColor: '#006868',
  },
  planSaveText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
    color: '#FFFFFF',
  },
  logOutButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },

  logOutText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    color: '#B42318',
  },

  screen: {
    gap: 20,
  },

  heading: {
    gap: 12,
  },

  eyebrow: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    letterSpacing: 1,
    color: '#111111',
  },

  title: {
    fontFamily: 'Inter_700Bold',
    fontSize: 24,
    color: '#4A4A4A',
  },

  backButton: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
  },

  backText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: '#111111',
  },

  editCard: {
    borderRadius: 25,
    padding: 18,
    gap: 26,
  },

  avatarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    flexWrap: 'wrap',
  },

  avatar: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },

  initials: {
    fontFamily: 'Inter_500Medium',
    fontSize: 20,
    color: '#4A4A4A',
  },

  avatarButton: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: 44,
    justifyContent: 'center',
  },

  field: {
    gap: 8,
  },

  fieldLabel: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: '#FFFFFF',
  },

  input: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: '#111111',
  },

  experienceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },

  experienceButton: {
    flexGrow: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },

  selectedExperience: {
    backgroundColor: '#CEFF32',
    borderWidth: 1,
    borderColor: '#09FB8B',
  },

  choiceText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    color: '#111111',
  },

  daysRow: {
    flexDirection: 'row',
    gap: 4,
  },

  dayButton: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },

  dayText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 10,
    color: '#4A4A4A',
  },

  dayDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#ABABAB',
  },

  selectedDot: {
    backgroundColor: '#FF6DB8',
  },

  helper: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    color: '#FFFFFF',
  },

  // Match the shared Profile card action.
  saveButton: {
    minHeight: 44,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#B7EFDE',
    backgroundColor: '#006868',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },

  buttonText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: '#111111',
  },

  pressed: {
    opacity: 0.75,
  },
});